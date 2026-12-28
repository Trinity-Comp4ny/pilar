import type { ReactNode } from "react";
import { CreditCard } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { cn } from "@/lib/utils";
import type { CartaoItem } from "../hooks/useContasCartoes";
import type { Fatura } from "../hooks/useFaturas";
import { MESES, vencimentoRelativo } from "./faturaHelpers";

const restante = (f: Fatura) => f.valor_total - f.valor_pago;
const pagavel = (f: Fatura) => f.status !== "Paga" && f.status !== "Aberta" && f.valor_total > 0;

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: string; nota?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-muted">{rotulo}</dt>
      <dd className="text-base font-semibold tabular-nums text-ink">{valor}</dd>
      {nota && <dd className="text-xs text-ink-muted">{nota}</dd>}
    </div>
  );
}

function CartaoCard({
  cartao,
  faturas,
  onAbrir,
  onDetalhe,
  onPagar,
}: {
  cartao: CartaoItem;
  /** Em aberto, da que vence primeiro para a última. */
  faturas: Fatura[];
  onAbrir: () => void;
  onDetalhe: (f: Fatura) => void;
  onPagar: (f: Fatura) => void;
}) {
  const formatCurrency = useMoneyMask();
  const atual = faturas[0];
  const venc = atual ? vencimentoRelativo(atual.status, atual.data_vencimento) : null;
  const outras = faturas.slice(1);

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink">{cartao.nome}</h3>
          <p className="text-xs text-ink-muted">
            {cartao.tipo === "debito" ? "Débito" : "Crédito"} · fecha dia {cartao.dia_fechamento}, vence dia{" "}
            {cartao.dia_vencimento}
          </p>
        </div>
        {venc && (
          <Badge
            className={cn(
              "shrink-0",
              venc.vencida
                ? "bg-danger-soft text-danger-strong hover:bg-danger-soft"
                : "bg-muted text-ink-soft hover:bg-muted"
            )}
          >
            {venc.label}
          </Badge>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-4">
        <Numero
          rotulo={atual ? `Fatura de ${MESES[atual.mes_referencia - 1].toLowerCase()}` : "Fatura"}
          valor={formatCurrency(atual ? restante(atual) : 0)}
          nota={atual ? undefined : "nada em aberto"}
        />
        <Numero
          rotulo="Limite livre"
          valor={formatCurrency(cartao.disponivel ?? 0)}
          nota={`de ${formatCurrency(cartao.limite ?? 0)}`}
        />
      </dl>

      {outras.length > 0 && (
        <p className="text-xs text-ink-muted">
          Mais {outras.length === 1 ? "1 fatura" : `${outras.length} faturas`} em aberto, somando{" "}
          {formatCurrency(outras.reduce((acc, f) => acc + restante(f), 0))}.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={onAbrir} aria-label={`Abrir cartão ${cartao.nome}`}>
          Abrir cartão
        </Button>
        {atual && (
          <Button variant="outline" size="sm" onClick={() => onDetalhe(atual)}>
            Ver compras
          </Button>
        )}
        {atual && pagavel(atual) && (
          <Button variant="brand" size="sm" className="ml-auto" onClick={() => onPagar(atual)}>
            Pagar fatura
          </Button>
        )}
      </div>
    </Card>
  );
}

interface CarteiraCartoesProps {
  cartoes: CartaoItem[];
  faturas: Fatura[];
  faturasComErro: boolean;
  adicionar: ReactNode;
  onCartao: (id: string) => void;
  onDetalhe: (f: Fatura) => void;
  onPagar: (f: Fatura) => void;
}

/** Um cartão de crédito por bloco: quanto deve, quando vence e quanto ainda cabe. */
export function CarteiraCartoes({
  cartoes,
  faturas,
  faturasComErro,
  adicionar,
  onCartao,
  onDetalhe,
  onPagar,
}: CarteiraCartoesProps) {
  const formatCurrency = useMoneyMask();
  const total = faturas.reduce((acc, f) => acc + restante(f), 0);

  return (
    <section aria-label="Cartões" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Cartões</h2>
          <p className="text-xs text-ink-muted">
            {faturasComErro ? (
              "Não foi possível carregar as faturas. Recarregue a página."
            ) : (
              <>
                Faturas a pagar <span className="tabular-nums">{formatCurrency(total)}</span>
              </>
            )}
          </p>
        </div>
        {adicionar}
      </div>
      {cartoes.length === 0 ? (
        <Card>
          <EmptyState
            icon={CreditCard}
            title="Nenhum cartão cadastrado"
            description="Cadastre o cartão do escritório para acompanhar as faturas dele."
            className="px-5 py-8"
          />
        </Card>
      ) : (
        cartoes.map((cartao) => (
          <CartaoCard
            key={cartao.id}
            cartao={cartao}
            faturas={faturas.filter((f) => f.cartao_id === cartao.id)}
            onAbrir={() => onCartao(cartao.id)}
            onDetalhe={onDetalhe}
            onPagar={onPagar}
          />
        ))
      )}
    </section>
  );
}
