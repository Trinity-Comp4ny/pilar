import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Pencil, Scale, Trash2 } from "lucide-react";
import { RowActions } from "@/components/data/RowActions";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { normalizar } from "@/lib/ajudaBusca";
import { formatDate } from "@/lib/format";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { menorValorProposta } from "@/lib/obras";
import { diferencasDoComparativo } from "@/pages/obras/lib/comparativoCotacao";
import { useObraEtapas } from "@/pages/obras/hooks/useObraFrentes";
import {
  useObraCotacoes,
  useDeleteCotacao,
  type CotacaoComPropostas,
  type CotacaoRow,
} from "@/pages/obras/hooks/useObraCotacoes";
import { CotacaoFormDialog } from "./CotacaoFormDialog";
import { CotacaoDetalhe } from "./CotacaoDetalhe";
import { ObraSolicitacoesCompra } from "./ObraSolicitacoesCompra";
import { ListaViva } from "@/components/motion/ListaViva";

interface Props {
  obraId: string;
  canEdit: boolean;
  busca: string;
  /** Formulário de cotação nova: quem abre é a barra da aba Compras. */
  criando: boolean;
  aoFecharCriacao: () => void;
}

/** Pedidos de compra e cotações da obra, com o comparativo de preços ao lado da lista. */
export function ObraCotacoesTab({ obraId, canEdit, busca, criando, aoFecharCriacao }: Props) {
  const formatCurrency = useMoneyMask();
  const { data: cotacoes = [], isLoading } = useObraCotacoes(obraId);
  const { data: frentes = [] } = useObraEtapas(obraId);
  const del = useDeleteCotacao(obraId);

  const [editando, setEditando] = useState<CotacaoRow | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirmDel, setConfirmDel] = useState<CotacaoComPropostas | null>(null);

  const frenteNome = useMemo(() => new Map(frentes.map((f) => [f.id, f.nome])), [frentes]);

  const cotacaoId = searchParams.get("cotacao");
  const termo = normalizar(busca.trim());
  const visiveis = termo ? cotacoes.filter((c) => normalizar(c.descricao).includes(termo)) : cotacoes;
  const escolhida = cotacoes.find((c) => c.id === cotacaoId);
  // Sem escolha, a tela larga já mostra o comparativo de quem espera decisão; na estreita só a lista.
  const detalheAtual =
    escolhida ?? visiveis.find((c) => c.status === "aberta" && c.propostas.length > 0) ?? visiveis[0];
  const selecionarCotacao = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set("cotacao", id);
    else next.delete("cotacao");
    setSearchParams(next, { replace: true });
  };

  if (isLoading) return <Skeleton className="h-40 w-full rounded-2xl" />;

  return (
    <div className="space-y-4">
      <ObraSolicitacoesCompra obraId={obraId} canEdit={canEdit} cotacoes={cotacoes} />

      {cotacoes.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="Nenhuma cotação ainda"
          description="Registre o que precisa cotar, junte os preços dos fornecedores e compare antes de decidir a compra."
        />
      ) : visiveis.length === 0 && !escolhida ? (
        <p className="text-sm text-muted-foreground">Nenhuma cotação com esse nome.</p>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ListaViva
            as="ul"
            className={cn(
              "divide-y divide-border rounded-xl border border-border bg-card",
              // Sem largura para as duas, a cotação aberta fica no lugar da lista.
              escolhida && "max-xl:hidden"
            )}
          >
            {visiveis.map((c) => {
              const equivalentes = diferencasDoComparativo(c).length === 0;
              const menor = equivalentes ? menorValorProposta(c.propostas) : null;
              const etapa = c.obra_frente_id ? frenteNome.get(c.obra_frente_id) : null;
              const qtd = c.quantidade != null ? `${c.quantidade}${c.unidade ? ` ${c.unidade}` : ""}` : null;
              const aberta = detalheAtual?.id === c.id;
              return (
                <li
                  key={c.id}
                  className={cn(
                    "flex items-center gap-1 pr-2 first:rounded-t-xl last:rounded-b-xl",
                    aberta && "xl:bg-muted"
                  )}
                >
                  <button
                    type="button"
                    aria-current={aberta || undefined}
                    onClick={() => selecionarCotacao(c.id)}
                    className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-xl px-4 py-3 text-left hover:bg-muted/60"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">{c.descricao}</span>
                      <span className="block text-xs text-muted-foreground">
                        {[qtd, etapa, c.prazo_necessidade && `até ${formatDate(c.prazo_necessidade)}`]
                          .filter(Boolean)
                          .join(" · ") || "Sem detalhes"}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {c.propostas.length === 0
                          ? "Sem propostas"
                          : `${c.propostas.length} ${c.propostas.length === 1 ? "proposta" : "propostas"}`}
                        {menor != null && <span className="ml-1.5 text-ink">· menor {formatCurrency(menor)}</span>}
                        {!equivalentes && <span className="ml-1.5 text-ink">· itens não equivalentes</span>}
                      </span>
                      <StatusBadge domain="cotacao" status={c.status} />
                    </span>
                  </button>
                  {canEdit && (
                    <RowActions
                      label={c.descricao}
                      actions={[
                        { label: "Editar cotação", icon: Pencil, onClick: () => setEditando(c) },
                        {
                          label: "Excluir cotação",
                          icon: Trash2,
                          onClick: () => setConfirmDel(c),
                          destructive: true,
                        },
                      ]}
                    />
                  )}
                </li>
              );
            })}
          </ListaViva>

          {detalheAtual && (
            <div className={cn("min-w-0", !escolhida && "max-xl:hidden")}>
              <CotacaoDetalhe
                key={detalheAtual.id}
                onFechar={() => selecionarCotacao(null)}
                obraId={obraId}
                cotacao={detalheAtual}
                canEdit={canEdit}
              />
            </div>
          )}
        </div>
      )}

      {(criando || editando) && (
        <CotacaoFormDialog
          open
          onOpenChange={(v) => {
            if (v) return;
            setEditando(null);
            aoFecharCriacao();
          }}
          obraId={obraId}
          cotacao={editando}
        />
      )}

      <ConfirmDialog
        open={!!confirmDel}
        onOpenChange={(v) => !v && setConfirmDel(null)}
        onConfirm={async () => {
          if (!confirmDel) return;
          await del.mutateAsync(confirmDel.id);
          setConfirmDel(null);
        }}
        title="Excluir cotação?"
        itemName={confirmDel?.descricao}
        description="A cotação e suas propostas saem da obra. Despesas já lançadas na conta não são afetadas."
        variant="destructive"
        confirmText="Excluir"
        loading={del.isPending}
      />
    </div>
  );
}
