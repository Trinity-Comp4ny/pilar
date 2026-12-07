import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BusyMark } from "@/components/motion/BusyMark";
import { supabase } from "@/integrations/supabase/client";
import { analytics } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { msgErro } from "./erros";
import { buscarRegistros, ENTIDADES, sugerirAlvo, type Entidade } from "./atualizacoes";
import type { Acao } from "./useChat";

type Props = {
  index: number;
  acao: Acao;
  onExecutar: (runId: string, operacao: string, payload: Record<string, unknown>) => Promise<void>;
  onCancelar: (runId: string) => Promise<void>;
};

type Proposta = { entidade: Entidade; campo: string; valor: string | null; alvo_nome: string; projeto_nome: string };

const CAIXA = "w-full max-w-md rounded-2xl border text-sm";

export function AtualizarCard({ index, acao, onExecutar, onCancelar }: Props) {
  const [escolhido, setEscolhido] = useState("");
  const [digitado, setDigitado] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const proposta = useQuery({
    queryKey: ["acao-proposta", acao.runId],
    enabled: acao.status === "pendente",
    queryFn: async () => {
      const { data, error } = await supabase.from("agent_runs").select("result").eq("id", acao.runId).single();
      if (error) throw error;
      return data.result as unknown as Proposta;
    },
  });
  const p = proposta.data;
  const config = p ? ENTIDADES[p.entidade] : undefined;
  const campo = p ? config?.campos[p.campo] : undefined;

  const registros = useQuery({
    queryKey: ["acao-registros", p?.entidade],
    enabled: acao.status === "pendente" && !!config,
    queryFn: () => buscarRegistros(p!.entidade),
  });

  if (acao.status !== "pendente") {
    return (
      <div className={`${CAIXA} border-border bg-muted/40 p-4 text-muted-foreground`}>
        {acao.status === "feito" ? "Alteração feita." : "Ação cancelada."}
      </div>
    );
  }
  if (!p || !config || !campo) {
    return (
      <div className={`${CAIXA} border-border bg-card p-4 text-muted-foreground`}>
        {proposta.isError ? "Não consegui carregar a alteração." : "Preparando a alteração…"}
      </div>
    );
  }

  const id = escolhido || sugerirAlvo(registros.data ?? [], p.alvo_nome, p.projeto_nome);
  const registro = registros.data?.find((r) => r.id === id);
  const valor = digitado ?? p.valor ?? "";
  const rotulo = (v: string | null | undefined) =>
    !v ? "—" : campo.opcoes ? (campo.opcoes.find((o) => o.valor === v)?.rotulo ?? v) : formatDate(v);

  const executar = async () => {
    setSalvando(true);
    try {
      await onExecutar(acao.runId, "atualizar", { entidade: p.entidade, id, campo: p.campo, valor });
      analytics.track("ia_acao_confirmada", { operacao: "atualizar" });
      toast.success("Alteração feita");
    } catch (e) {
      toast.error("Não foi possível alterar", { description: msgErro(e) });
    } finally {
      setSalvando(false);
    }
  };

  const cancelar = async () => {
    await onCancelar(acao.runId);
    analytics.track("ia_acao_cancelada", { operacao: "atualizar" });
  };

  return (
    <div className={`${CAIXA} border-border bg-card shadow-elegant`}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-ink">
          <Zap className="h-4 w-4" />
        </span>
        <p className="font-medium text-foreground">
          Alterar {campo.rotulo.toLowerCase()} · {config.nome.toLowerCase()}
        </p>
      </div>

      <div className="space-y-3 px-4 py-4">
        <div className="space-y-1.5">
          <Label htmlFor={`atualizar-${index}`} className="text-xs text-muted-foreground">
            {config.nome}
          </Label>
          <Select value={id} onValueChange={setEscolhido}>
            <SelectTrigger id={`atualizar-${index}`} className="h-9">
              <SelectValue placeholder={registros.isLoading ? "Carregando…" : "Selecione…"} />
            </SelectTrigger>
            <SelectContent>
              {(registros.data ?? []).map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.projeto ? `${r.nome} · ${r.projeto}` : r.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs text-muted-foreground">{campo.rotulo}</span>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">{rotulo(registro?.atual[p.campo])}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            {campo.opcoes ? (
              <Select value={valor} onValueChange={setDigitado}>
                <SelectTrigger className="h-9 flex-1" aria-label={`Novo ${campo.rotulo.toLowerCase()}`}>
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {campo.opcoes.map((o) => (
                    <SelectItem key={o.valor} value={o.valor}>
                      {o.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <DatePicker value={valor} onChange={setDigitado} placeholder="Nova data" className="h-9 flex-1" />
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
        <Button variant="ghost" size="sm" onClick={cancelar} disabled={salvando}>
          Cancelar
        </Button>
        <Button size="sm" variant="brand" className="gap-1.5" onClick={executar} disabled={salvando || !id || !valor}>
          {salvando ? <BusyMark className="h-4 w-4" /> : <Check className="h-4 w-4" />} Confirmar
        </Button>
      </div>
    </div>
  );
}
