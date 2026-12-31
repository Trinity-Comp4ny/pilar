import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FaixaVencimento, FinanceiroVisao } from "../hooks/useFinanceiroVisao";
import { participacao, type Parte } from "../lib/participacao";
import { LegendaGrafico, SAIDA_HACHURADA } from "./LegendaGrafico";

function Painel({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{titulo}</CardTitle>
        {descricao && <CardDescription>{descricao}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const Vazio = ({ children }: { children: ReactNode }) => (
  <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>
);

const FAIXA: Record<FaixaVencimento, string> = {
  vencido: "Vencido",
  ate_7: "Em 7 dias",
  ate_30: "8 a 30 dias",
  ate_60: "31 a 60 dias",
  depois: "Depois",
};

/** Tudo o que está em aberto hoje, por quando vence. Não segue o período da tela. */
export function VencimentosCard({ vencimentos }: { vencimentos: FinanceiroVisao["vencimentos"] }) {
  const formatCurrency = useMoneyMask();
  const maior = Math.max(...vencimentos.flatMap((v) => [v.receber, v.pagar]), 0);
  const barra = (rotulo: string, valor: number, cor: string) => (
    <div className="flex items-center gap-2">
      <span className="sr-only">{rotulo}</span>
      {valor > 0 && (
        <span
          aria-hidden="true"
          className="h-3 shrink-0 rounded-r"
          // Guarda o lugar do valor ao lado: sem isso ele espreme só a barra maior e a proporção se perde.
          style={{ minWidth: 3, width: `calc((100% - 104px) * ${valor / maior})`, background: cor }}
        />
      )}
      <span className={cn("whitespace-nowrap text-xs tabular-nums", valor === 0 && "text-muted-foreground")}>
        {formatCurrency(valor)}
      </span>
    </div>
  );

  return (
    <Painel titulo="A receber e a pagar por vencimento" descricao="Tudo o que está em aberto hoje e quando vence">
      {maior === 0 ? (
        <Vazio>Nada em aberto.</Vazio>
      ) : (
        <>
          <ul className="space-y-3">
            {vencimentos.map((v) => (
              <li
                key={v.faixa}
                className="grid items-center gap-3"
                style={{ gridTemplateColumns: "88px minmax(0, 1fr)" }}
              >
                <span
                  className={cn(
                    "text-[13px]",
                    v.faixa === "vencido" && v.receber + v.pagar > 0 && "font-medium text-danger-mid"
                  )}
                >
                  {FAIXA[v.faixa]}
                </span>
                <div className="space-y-1">
                  {barra("A receber", v.receber, "hsl(var(--chart-success))")}
                  {barra("A pagar", v.pagar, SAIDA_HACHURADA)}
                </div>
              </li>
            ))}
          </ul>
          <LegendaGrafico className="mt-4" entrada="A receber" saida="A pagar" />
        </>
      )}
    </Painel>
  );
}

/** Quanto cada projeto deixou no período. A linha do meio é o zero: à esquerda, prejuízo. */
export function ResultadoProjetosCard({ projetos, total }: { projetos: FinanceiroVisao["projetos"]; total: number }) {
  const formatCurrency = useMoneyMask();
  const linhas = projetos.map((p) => ({ ...p, resultado: p.receitas - p.despesas }));
  const prejuizo = Math.max(...linhas.map((p) => -p.resultado), 0);
  const escala = prejuizo + Math.max(...linhas.map((p) => p.resultado), 0) || 1;
  const zero = (prejuizo / escala) * 100;

  return (
    <Painel
      titulo="Resultado por projeto"
      descricao={
        total > projetos.length
          ? `Receitas menos despesas no período. Os ${projetos.length} de maior movimento, de ${total}`
          : "Receitas menos despesas de cada projeto, no período"
      }
    >
      {linhas.length === 0 ? (
        <Vazio>Nenhum lançamento ligado a projeto no período.</Vazio>
      ) : (
        <ul className="space-y-4">
          {linhas.map((p) => {
            const largura = (Math.abs(p.resultado) / escala) * 100;
            const negativo = p.resultado < 0;
            return (
              <li key={p.id}>
                <div className="flex justify-between gap-3 text-[13px]">
                  <span className="truncate" title={p.nome}>
                    {p.nome}
                  </span>
                  <span className="flex shrink-0 gap-3 tabular-nums">
                    {p.receitas > 0 && (
                      <span className="text-muted-foreground">
                        margem {formatPercent((p.resultado / p.receitas) * 100, 0)}
                      </span>
                    )}
                    <strong className={cn("font-semibold", negativo ? "text-negative-strong" : "text-positive-strong")}>
                      {formatCurrency(p.resultado)}
                    </strong>
                  </span>
                </div>
                <div aria-hidden="true" className="relative mt-1.5 h-2.5">
                  <span
                    className="absolute inset-y-0 rounded-sm"
                    style={{
                      left: `${negativo ? zero - largura : zero}%`,
                      width: `${largura}%`,
                      background: `hsl(var(--chart-${negativo ? "danger" : "success"}))`,
                    }}
                  />
                  <span
                    className="absolute border-l border-ink-disabled"
                    style={{ top: -2, bottom: -2, left: `${zero}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Painel>
  );
}

interface ParticipacaoProps {
  titulo: string;
  descricao: string;
  partes: Parte[];
  vazio: ReactNode;
}

/** Quanto cada parte pesa no total. Com valor negativo não há porcentagem que faça sentido: mostra só o valor. */
export function ParticipacaoCard({ titulo, descricao, partes, vazio }: ParticipacaoProps) {
  const formatCurrency = useMoneyMask();
  const total = partes.reduce((s, p) => s + p.value, 0);
  const comPct = total > 0 && partes.every((p) => p.value >= 0);

  return (
    <Painel titulo={titulo} descricao={descricao}>
      {partes.length === 0 ? (
        <Vazio>{vazio}</Vazio>
      ) : (
        <ul className="space-y-3.5">
          {partes.map((p) => (
            <li key={p.name}>
              <div className="flex justify-between gap-3 text-[13px]">
                <span className="truncate" title={p.name}>
                  {p.name}
                </span>
                <span className="flex shrink-0 gap-3 tabular-nums">
                  {comPct && <strong className="font-semibold">{participacao(p.value, total)}</strong>}
                  <span className={p.value < 0 ? "text-danger-mid" : "text-muted-foreground"}>
                    {formatCurrency(p.value)}
                  </span>
                </span>
              </div>
              {comPct && (
                <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-sm bg-muted">
                  <div
                    className="h-full rounded-sm"
                    style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Painel>
  );
}
