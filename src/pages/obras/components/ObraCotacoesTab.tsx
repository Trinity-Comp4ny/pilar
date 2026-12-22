import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Pencil, Plus, Scale, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
import { CotacaoDetailDialog } from "./CotacaoDetailDialog";
import { ObraSolicitacoesCompra } from "./ObraSolicitacoesCompra";
import { ListaViva } from "@/components/motion/ListaViva";

export function ObraCotacoesTab({ obraId, canEdit }: { obraId: string; canEdit: boolean }) {
  const formatCurrency = useMoneyMask();
  const { data: cotacoes = [], isLoading } = useObraCotacoes(obraId);
  const { data: frentes = [] } = useObraEtapas(obraId);
  const del = useDeleteCotacao(obraId);

  const [form, setForm] = useState<{ cotacao?: CotacaoRow | null } | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirmDel, setConfirmDel] = useState<CotacaoComPropostas | null>(null);

  const frenteNome = useMemo(() => new Map(frentes.map((f) => [f.id, f.nome])), [frentes]);

  const cotacaoId = searchParams.get("cotacao");
  const detalheAtual = cotacoes.find((c) => c.id === cotacaoId);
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
      {canEdit && cotacoes.length > 0 && (
        <div className="flex justify-end">
          <Button variant="brand" size="sm" onClick={() => setForm({})}>
            <Plus className="mr-1.5 h-4 w-4" />
            Nova cotação
          </Button>
        </div>
      )}

      {cotacoes.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="Nenhuma cotação ainda"
          description="Registre o que precisa cotar, junte os preços dos fornecedores e compare antes de decidir a compra."
          action={canEdit ? { label: "Nova cotação", onClick: () => setForm({}) } : undefined}
        />
      ) : (
        <ListaViva className="grid gap-3 sm:grid-cols-2">
          {cotacoes.map((c) => {
            const equivalentes = diferencasDoComparativo(c).length === 0;
            const menor = equivalentes ? menorValorProposta(c.propostas) : null;
            const etapa = c.obra_frente_id ? frenteNome.get(c.obra_frente_id) : null;
            const qtd = c.quantidade != null ? `${c.quantidade}${c.unidade ? ` ${c.unidade}` : ""}` : null;
            return (
              <Card
                key={c.id}
                className="cursor-pointer rounded-2xl border border-black/5 bg-white transition-colors hover:border-black/10"
                onClick={() => selecionarCotacao(c.id)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{c.descricao}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {[qtd, etapa, c.prazo_necessidade && `até ${formatDate(c.prazo_necessidade)}`]
                          .filter(Boolean)
                          .join(" · ") || "Sem detalhes"}
                      </p>
                    </div>
                    <StatusBadge domain="cotacao" status={c.status} />
                  </div>

                  <div className="mt-3 flex items-end justify-between">
                    <div className="text-xs text-muted-foreground">
                      {c.propostas.length === 0
                        ? "Sem propostas"
                        : `${c.propostas.length} ${c.propostas.length === 1 ? "proposta" : "propostas"}`}
                      {menor != null && <span className="ml-1.5 text-ink">· menor {formatCurrency(menor)}</span>}
                      {!equivalentes && <span className="ml-1.5 text-ink">· itens não equivalentes</span>}
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 gap-0.5" onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setForm({ cotacao: c })}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setConfirmDel(c)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </ListaViva>
      )}

      {form && (
        <CotacaoFormDialog open onOpenChange={(v) => !v && setForm(null)} obraId={obraId} cotacao={form.cotacao} />
      )}

      {detalheAtual && (
        <CotacaoDetailDialog
          open
          onOpenChange={(v) => !v && selecionarCotacao(null)}
          obraId={obraId}
          cotacao={detalheAtual}
          canEdit={canEdit}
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
