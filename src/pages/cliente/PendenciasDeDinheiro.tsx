import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DIAS_AVISO, pendenciasDasParcelas } from "@/pages/portal/pendenciasFinanceiras";
import type { ParcelaPortal, PortalFinanceiro } from "@/hooks/usePortalFinanceiro";

interface Item {
  chave: string;
  titulo: string;
  detalhe: string;
  to: string;
  acao: string;
  urgente?: boolean;
}

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

/** Uma linha por projeto e situação: proposta, comprovante recusado, atraso e vencimento próximo. */
export function itensPendentes(financeiro: PortalFinanceiro, formatCurrency: (v: number) => string): Item[] {
  const comProposta = new Set(financeiro.propostas.map((p) => p.projeto_id));
  const itens: Item[] = financeiro.propostas.map((p) => ({
    chave: `proposta-${p.projeto_id}`,
    titulo: "Proposta aguardando sua aprovação",
    detalhe: p.projeto_nome,
    to: `/cliente/projeto/${p.projeto_id}`,
    acao: "Ver proposta",
  }));

  // Antes do aceite as parcelas são só a condição de pagamento da proposta: não se cobra.
  const { recusadas, atrasadas, proximas } = pendenciasDasParcelas(
    financeiro.parcelas.filter((p) => !comProposta.has(p.projeto_id))
  );
  const grupos: [string, ParcelaPortal[], (ps: ParcelaPortal[]) => string, (ps: ParcelaPortal[]) => string][] = [
    [
      "recusada",
      recusadas,
      (ps) => plural(ps.length, "comprovante recusado", "comprovantes recusados"),
      () => "veja o motivo e envie outro",
    ],
    [
      "atrasada",
      atrasadas,
      (ps) => plural(ps.length, "parcela em atraso", "parcelas em atraso"),
      (ps) => `${ps.length === 1 ? "venceu" : "a mais antiga venceu"} em ${formatDate(ps[0].data_vencimento)}`,
    ],
    [
      "proxima",
      proximas,
      (ps) => plural(ps.length, "parcela vencendo", "parcelas vencendo") + ` em ${DIAS_AVISO} dias`,
      (ps) => `${ps.length === 1 ? "vence" : "a primeira vence"} em ${formatDate(ps[0].data_vencimento)}`,
    ],
  ];
  for (const [tipo, parcelas, titulo, quando] of grupos) {
    for (const projetoId of new Set(parcelas.map((p) => p.projeto_id))) {
      const ps = parcelas.filter((p) => p.projeto_id === projetoId);
      itens.push({
        chave: `${tipo}-${projetoId}`,
        titulo: titulo(ps),
        detalhe: [ps[0].projeto_nome, formatCurrency(ps.reduce((s, p) => s + p.valor, 0)), quando(ps)].join(" · "),
        to: `/cliente/projeto/${projetoId}/financeiro`,
        acao: ps.length === 1 ? "Ver parcela" : "Ver parcelas",
        urgente: tipo !== "proxima",
      });
    }
  }
  return itens;
}

export function PendenciasDeDinheiro({ financeiro }: { financeiro: PortalFinanceiro }) {
  const formatCurrency = useMoneyMask();
  return itensPendentes(financeiro, formatCurrency).map((item) => (
    <Card key={item.chave} className={item.urgente ? "border-danger-mid-border" : "border-warning-mid-border"}>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 basis-56">
          <p className={cn("text-sm font-semibold", item.urgente && "text-danger-strong")}>{item.titulo}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{item.detalhe}</p>
        </div>
        <Button asChild variant="brand" size="sm" className="h-11 sm:h-9">
          <Link to={item.to}>{item.acao}</Link>
        </Button>
      </CardContent>
    </Card>
  ));
}
