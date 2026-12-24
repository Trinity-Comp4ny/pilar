import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, PencilLine, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { analytics } from "@/lib/analytics";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { getSafeErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { alvoDe, type Completar, contarRegistros, lerNumero, preencher } from "./completar";

type Props = {
  itens: Completar[];
  /** Tira da mensagem o que já foi preenchido. */
  onPreenchidos: (item: Completar, ids: string[]) => void;
  onRefazer: () => void;
  /** Já houve preenchimento nesta mensagem: a resposta acima ficou velha. */
  preencheu: boolean;
  ocupado: boolean;
};

/** Preenche na própria conversa o dado que faltou na conta (SPEC 214). Só grava ao salvar. */
export function CompletarCadastro({ itens, onPreenchidos, onRefazer, preencheu, ocupado }: Props) {
  const validos = itens.filter((c) => alvoDe(c) && c.registros.length > 0);
  if (validos.length === 0 && !preencheu) return null;
  return (
    <div className="mt-3 space-y-2">
      {validos.map((c) => (
        <Bloco key={`${c.fonte}.${c.campo}`} item={c} onPreenchidos={(ids) => onPreenchidos(c, ids)} />
      ))}
      {preencheu && (
        <Button size="sm" variant="brand" className="gap-1.5 max-md:h-11" onClick={onRefazer} disabled={ocupado}>
          <RotateCw className="h-3.5 w-3.5" /> Refazer a conta
        </Button>
      )}
    </div>
  );
}

function Bloco({ item, onPreenchidos }: { item: Completar; onPreenchidos: (ids: string[]) => void }) {
  const alvo = alvoDe(item)!;
  const cache = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const ler = (v: string): string | number | null => {
    if (alvo.tipo === "data") return v || null;
    if (alvo.tipo === "dinheiro") return parseCurrencyString(v) || null;
    return lerNumero(v);
  };
  const prontos = Object.fromEntries(
    item.registros.flatMap((r) => {
      const v = ler(valores[r.id] ?? "");
      return v === null ? [] : [[r.id, v]];
    })
  );
  const invalidos = item.registros.filter((r) => (valores[r.id] ?? "").trim() !== "" && !(r.id in prontos));
  const quantos = Object.keys(prontos).length;

  const salvar = async () => {
    setSalvando(true);
    try {
      const r = await preencher(item, prontos, cache);
      const feitos = r.filter((x) => x.ok).map((x) => x.id);
      const falhas = r.length - feitos.length;
      if (feitos.length > 0) {
        analytics.track("ia_cadastro_completado", { campo: `${item.fonte}.${item.campo}`, quantidade: feitos.length });
        toast.success(`${contarRegistros(item.fonte, feitos.length)} com ${item.rotulo}`);
        onPreenchidos(feitos);
      }
      if (falhas > 0) {
        toast.error(`${contarRegistros(item.fonte, falhas)} sem alteração`, {
          description: "O dado já foi preenchido por outra pessoa ou seu perfil não pode alterar.",
        });
      }
    } catch (e) {
      toast.error("Não foi possível salvar", { description: getSafeErrorMessage(e) });
    } finally {
      setSalvando(false);
    }
  };

  const campo = (r: { id: string; nome: string }) => {
    const id = `completar-${item.campo}-${r.id}`;
    const valor = valores[r.id] ?? "";
    const mudar = (v: string) => setValores((atual) => ({ ...atual, [r.id]: v }));
    const invalido = invalidos.some((x) => x.id === r.id);
    return (
      <div key={r.id} className="flex items-center gap-3 max-sm:flex-col max-sm:items-stretch max-sm:gap-1.5">
        <Label htmlFor={id} className="min-w-0 flex-1 truncate" title={r.nome}>
          {r.nome}
        </Label>
        <div className="flex w-40 items-center gap-2 max-sm:w-full">
          {alvo.tipo === "data" ? (
            <DatePicker id={id} value={valor} onChange={mudar} className="h-9 w-full" />
          ) : alvo.tipo === "dinheiro" ? (
            <MoneyInput id={id} value={valor} onChange={mudar} className="h-9" />
          ) : (
            <Input
              id={id}
              inputMode="decimal"
              value={valor}
              onChange={(e) => mudar(e.target.value)}
              aria-invalid={invalido}
              placeholder="0,00"
              className="h-9 tabular-nums"
            />
          )}
          {alvo.unidade && <span className="w-5 shrink-0 text-xs text-muted-foreground">{alvo.unidade}</span>}
        </div>
      </div>
    );
  };

  const restantes = item.quantidade - item.registros.length;

  return (
    <Collapsible open={aberto} onOpenChange={setAberto} className="rounded-lg border border-border bg-surface-app">
      <CollapsibleTrigger className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[13px] font-medium text-ink md:min-h-9">
        <PencilLine className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="flex-1">
          Preencher {item.rotulo} de {contarRegistros(item.fonte, item.quantidade)}
        </span>
        <ChevronDown
          className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-180")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="space-y-2.5 border-t border-border px-3 py-3">
          {item.registros.map(campo)}
          {invalidos.length > 0 && (
            <p className="text-xs text-danger-strong" role="alert">
              Use só número maior que zero, como 250,5.
            </p>
          )}
          {restantes > 0 && (
            <p className="text-xs text-muted-foreground">
              Salve estes e refaça a conta para ver {restantes === 1 ? "o que falta" : `os outros ${restantes}`}.
            </p>
          )}
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="brand"
              className="max-md:h-11"
              loading={salvando}
              disabled={quantos === 0 || invalidos.length > 0}
              onClick={salvar}
            >
              {quantos === 0 ? "Salvar" : `Salvar ${contarRegistros(item.fonte, quantos)}`}
            </Button>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
