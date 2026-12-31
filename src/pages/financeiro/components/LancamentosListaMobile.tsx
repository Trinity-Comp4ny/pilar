import { format, isToday, isTomorrow, isYesterday, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Paperclip, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { SwipeRow } from "@/components/mobile/SwipeRow";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { getDisplayDate } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { liquidoDaVenda, parteJaPaga } from "./lancamentosRows";

interface Props {
  items: Lancamento[];
  loading: boolean;
  /** Vazio por filtro ("Nenhum lançamento com esses filtros") ou de verdade. */
  temFiltro: boolean;
  canEdit: boolean;
  comAnexo: (l: Lancamento) => boolean;
  isPaid: (l: Lancamento) => boolean;
  isOverdue: (l: Lancamento) => boolean;
  /** Toque na linha: abre o detalhe. */
  onOpen: (l: Lancamento) => void;
  /** Deslizar para a direita: dar baixa (abre o registro de pagamento). */
  onMarkPaid: (l: Lancamento) => void;
  /** Deslizar para a esquerda: excluir (quem chama confirma). */
  onDelete: (l: Lancamento) => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

/** "Hoje, 19 out", "Ontem, 18 out", "Amanhã, 20 out" ou "sábado, 18 out". */
function rotuloDoDia(iso: string | null | undefined): string {
  if (!iso) return "Sem data";
  const d = parseISO(iso);
  const dia = format(d, "d MMM", { locale: ptBR }).replace(".", "");
  if (isToday(d)) return `Hoje, ${dia}`;
  if (isYesterday(d)) return `Ontem, ${dia}`;
  if (isTomorrow(d)) return `Amanhã, ${dia}`;
  return `${format(d, "EEEE", { locale: ptBR })}, ${dia}`;
}

/** Grupos de linhas seguidas com o mesmo dia: respeita a ordenação que veio do banco. */
function agruparPorDia(items: Lancamento[]) {
  const grupos: { dia: string | null; itens: Lancamento[] }[] = [];
  for (const l of items) {
    const dia = getDisplayDate(l.data_efetivacao, l.data_vencimento, l.status) ?? null;
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === dia) ultimo.itens.push(l);
    else grupos.push({ dia, itens: [l] });
  }
  return grupos;
}

/** Líquido do dia (entradas − saídas), sem transferências (só movem entre contas). */
function liquidoDoDia(itens: Lancamento[]): number {
  return itens.reduce(
    (acc, l) => (l.tipo === "receita" ? acc + l.valor : l.tipo === "despesa" ? acc - l.valor : acc),
    0
  );
}

function Linha({
  l,
  canEdit,
  paga,
  atrasada,
  comAnexo,
  onOpen,
  onMarkPaid,
  onDelete,
}: {
  l: Lancamento;
  canEdit: boolean;
  paga: boolean;
  atrasada: boolean;
  comAnexo: boolean;
  onOpen: () => void;
  onMarkPaid: () => void;
  onDelete: () => void;
}) {
  const formatCurrency = useMoneyMask();
  const isReceita = l.tipo === "receita";
  const isTransf = l.tipo === "transferencia";
  const podeMarcar = canEdit && !paga && !isTransf && !l.fatura_id && !l.taxa_de_receita_id;

  // A taxa do cartão sai junto com a venda (mesma regra do detalhe).
  const podeExcluir = canEdit && !l.taxa_de_receita_id;
  const jaPaga = parteJaPaga(l);
  const liquido = liquidoDaVenda(l);
  const apoio = [isTransf ? l.conta_nome : l.projeto_nome || l.categoria_nome, l.contraparte_nome]
    .filter(Boolean)
    .join(" · ");
  const parcela =
    !isTransf && l.parcela_numero && l.parcela_total && l.parcela_total > 1
      ? `${l.parcela_numero}/${l.parcela_total}`
      : null;

  return (
    <SwipeRow
      className="border-b border-black/5"
      acaoEsquerda={
        podeMarcar
          ? {
              tipo: "baixa",
              rotulo: isReceita ? "Receber" : "Pagar",
              solte: isReceita ? "receber" : "pagar",
              onAcionar: onMarkPaid,
            }
          : undefined
      }
      acaoDireita={podeExcluir ? { tipo: "excluir", onAcionar: onDelete } : undefined}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`${l.descricao}, ${isReceita ? "receita" : isTransf ? "transferência" : "despesa"}, ${formatCurrency(l.valor)}`}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onOpen();
        }}
        className="flex min-h-[64px] cursor-pointer items-center gap-3 px-5 py-3 outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate text-[15px] font-medium leading-snug text-ink">{l.descricao}</p>
          <p className="flex items-center gap-1.5 text-[13px] leading-snug text-muted-foreground">
            {atrasada && (
              <span className="shrink-0 rounded-tag bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger-mid">
                Atrasado
              </span>
            )}
            {!atrasada && !paga && (
              <span className="shrink-0 rounded-tag bg-info-soft px-2 py-0.5 text-xs font-semibold text-info-mid">
                {jaPaga ? "Parcial" : isReceita ? "A receber" : "A pagar"}
              </span>
            )}
            {comAnexo && <Paperclip className="h-3.5 w-3.5 shrink-0" aria-label="Tem anexo" />}
            <span className="truncate">
              {jaPaga ? `Resta de ${formatCurrency(jaPaga.total)} · ` : l.baixa_de_id ? "Pagamento parcial · " : ""}
              {liquido !== null && `Sem a taxa ${formatCurrency(liquido)} · `}
              {apoio}
              {apoio && paga ? " · " : ""}
              {paga ? l.status : ""}
              {parcela ? ` · ${parcela}` : ""}
            </span>
          </p>
        </div>
        {/* Cor só pelo sentido, como nos apps de banco: entrada em verde com "+", saída
            neutra. Vermelho fica para o que venceu. Efetivado em peso cheio, em aberto
            mais leve (SPEC 150, mobile P0). */}
        <span
          className={cn(
            "shrink-0 text-[15px] tabular-nums",
            paga ? "font-semibold" : "font-medium",
            isTransf ? "text-ink" : isReceita ? "text-positive-strong" : "text-negative-strong"
          )}
        >
          {isTransf ? "⇄" : isReceita ? "+" : "−"}
          {formatCurrency(l.valor)}
        </span>
      </div>
    </SwipeRow>
  );
}

/**
 * Lista de lançamentos do celular (SPEC 134): no lugar da tabela de 11 colunas, linhas
 * agrupadas por dia com descrição, apoio e valor. Deslizar para a direita dá baixa (mesmo
 * diálogo da tabela) e para a esquerda exclui (com confirmação). Toque abre o detalhe, que
 * segue como o caminho sem gesto para as duas ações.
 */
export function LancamentosListaMobile({
  items,
  loading,
  temFiltro,
  canEdit,
  comAnexo,
  isPaid,
  isOverdue,
  onOpen,
  onMarkPaid,
  onDelete,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: Props) {
  const formatCurrency = useMoneyMask();
  if (loading && items.length === 0) {
    return <Esqueleto linhas={7} label="Buscando lançamentos" />;
  }
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Plus}
        iconTone="brand"
        title={temFiltro ? "Nenhum lançamento com esses filtros" : "Nenhum lançamento ainda"}
        description={
          temFiltro
            ? "Mude o período ou limpe os filtros para ver mais."
            : "Registre a primeira entrada ou saída para ver o saldo e o que vence."
        }
      />
    );
  }

  return (
    <div className="-mx-6 border-y border-black/5 bg-background">
      {agruparPorDia(items).map((g) => (
        <section key={`${g.dia}-${g.itens[0].tipo}-${g.itens[0].id}`}>
          {/* Cabeçalho do dia fica preso no topo ao rolar, com o líquido do dia. */}
          <h3 className="sticky top-0 z-10 flex items-baseline justify-between gap-3 bg-background/95 px-5 pb-1.5 pt-4 text-xs font-semibold text-muted-foreground backdrop-blur">
            <span>{rotuloDoDia(g.dia)}</span>
            {g.itens.some((l) => l.tipo !== "transferencia") && (
              <span className="normal-case tracking-normal tabular-nums">
                {liquidoDoDia(g.itens) >= 0 ? "+" : "−"}
                {formatCurrency(Math.abs(liquidoDoDia(g.itens)))}
              </span>
            )}
          </h3>
          {g.itens.map((l) => (
            <Linha
              key={`${l.tipo}-${l.id}`}
              l={l}
              canEdit={canEdit}
              paga={isPaid(l)}
              atrasada={isOverdue(l)}
              comAnexo={comAnexo(l)}
              onOpen={() => onOpen(l)}
              onMarkPaid={() => onMarkPaid(l)}
              onDelete={() => onDelete(l)}
            />
          ))}
        </section>
      ))}
      {hasNextPage && (
        <div className="flex justify-center px-4 py-4">
          <Button variant="outline" size="sm" onClick={onLoadMore} loading={isFetchingNextPage}>
            Carregar mais
          </Button>
        </div>
      )}
    </div>
  );
}
