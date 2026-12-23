import { useState } from "react";
import { Search } from "lucide-react";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useBuscarLancamentos } from "../../hooks/useConciliacao";
import type { LinhaConciliacao } from "../../lib/conciliacao";
import { valorNoBanco, type Distribuicao, type LancamentoDaMovimentacao, type SobraDaDivida } from "@/lib/pagamento";

export type Escolha = { marcados: LancamentoDaMovimentacao[]; sobra: SobraDaDivida };

/** Uma movimentação do banco pode pagar várias contas, parte de uma, ou vir com juros (SPEC 204). */
export function EscolherLancamentos({
  linha,
  escolha,
  conta,
  onChange,
}: {
  linha: LinhaConciliacao;
  escolha: Escolha;
  conta: Distribuicao;
  onChange: (e: Escolha) => void;
}) {
  const dinheiro = useMoneyMask();
  const [busca, setBusca] = useState("");
  const lista = useBuscarLancamentos(linha.id, useDebouncedValue(busca, 300));
  const { marcados, sobra } = escolha;

  // O que já foi marcado continua à vista mesmo quando a busca muda.
  const ids = new Set(marcados.map((l) => l.id));
  const visiveis = [...marcados, ...(lista.data ?? []).filter((l) => !ids.has(l.id))];
  const alternar = (l: LancamentoDaMovimentacao) =>
    onChange({ ...escolha, marcados: ids.has(l.id) ? marcados.filter((m) => m.id !== l.id) : [...marcados, l] });

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar nome, projeto ou valor"
          aria-label="Buscar lançamentos"
          className="pl-9"
        />
      </div>

      {lista.isPending ? (
        <Esqueleto linhas={4} label="Buscando os lançamentos" />
      ) : lista.isError ? (
        <p className="text-sm text-danger-mid">Não foi possível buscar os lançamentos. Tente de novo.</p>
      ) : visiveis.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {busca ? "Nada encontrado com essa busca." : "Nenhum lançamento em aberto."}
        </p>
      ) : (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-xl border">
          {visiveis.map((l) => (
            <li key={l.id}>
              <Label
                htmlFor={`lanc-${l.id}`}
                className={cn(
                  "flex cursor-pointer items-start gap-3 px-4 py-3 font-normal hover:bg-muted/30",
                  ids.has(l.id) && "bg-muted/40"
                )}
              >
                <Checkbox
                  id={`lanc-${l.id}`}
                  checked={ids.has(l.id)}
                  onCheckedChange={() => alternar(l)}
                  className="mt-0.5"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{l.descricao}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {[
                      l.contraparte,
                      l.projeto,
                      !!l.taxa && `${dinheiro(l.valor)} no cartão, já sem a taxa`,
                      l.data && `${l.em_aberto ? "vencimento" : "já baixada em"} ${formatDate(l.data)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-foreground">{dinheiro(valorNoBanco(l))}</span>
              </Label>
            </li>
          ))}
        </ul>
      )}

      {marcados.length > 0 && (
        <div className="space-y-3 rounded-xl bg-muted/50 px-4 py-3 text-sm" aria-live="polite">
          <p className="flex justify-between gap-3">
            <span className="text-muted-foreground">
              {marcados.length} {marcados.length === 1 ? "escolhido" : "escolhidos"}
            </span>
            <span className="tabular-nums text-foreground">
              {dinheiro(conta.soma)} de {dinheiro(Math.abs(linha.valor))}
            </span>
          </p>
          {conta.itens === null ? (
            <p className="text-muted-foreground">
              {conta.diferenca < 0
                ? `Faltam ${dinheiro(-conta.diferenca)}. Escolha mais lançamentos.`
                : `Passou ${dinheiro(conta.diferenca)}. Tire algum da lista.`}
            </p>
          ) : conta.diferenca < 0 ? (
            <p className="text-muted-foreground">
              A diferença de {dinheiro(-conta.diferenca)} entra como juros em {conta.ajuste?.descricao}.
            </p>
          ) : (
            conta.diferenca > 0 && (
              <div className="space-y-2">
                <p className="text-muted-foreground">
                  Faltaram {dinheiro(conta.diferenca)} em {conta.ajuste?.descricao}. O que aconteceu?
                </p>
                <EscolhaChips
                  ariaLabel="O que fazer com a diferença"
                  value={sobra}
                  onChange={(v) => onChange({ ...escolha, sobra: v as SobraDaDivida })}
                  opcoes={[
                    { value: "aberto", label: "Fica em aberto" },
                    { value: "desconto", label: "Foi desconto" },
                  ]}
                />
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
