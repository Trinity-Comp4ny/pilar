import { isPaidStatus } from "@/lib/pagamento";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDownCircle, ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { TABLE_CELL_DENSE_CLASS, TABLE_HEAD_CLASS } from "@/components/ui/table";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { restaurar } from "@/lib/softDelete";
import { getDisplayDate } from "@/lib/dateUtils";
import { useFeatureAccess } from "@/hooks/useFeatureAccess";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { useLancamentosPaginados } from "../hooks/useLancamentosPaginados";
import { temAnexo, useLancamentosComAnexo } from "@/hooks/useLancamentoAnexos";
import { useGruposParcelaResumo } from "../hooks/useGruposParcelaResumo";
import type { LancamentosResumo } from "../hooks/useLancamentosResumo";
import { invalidateLancamentos } from "../tabs/Lancamentos";
import { LancamentoDetailSheet } from "./LancamentoDetailSheet";
import { LancamentoFormDialog } from "./LancamentoFormDialog";
import { TransferenciaFormDialog } from "./TransferenciaFormDialog";
import { LancamentosFilterBar } from "./LancamentosFilterBar";
import { useLancamentosFiltersData } from "../hooks/useLancamentosFiltersData";
import { defaultFilters, type LancamentosFilters } from "./lancamentosFilters";
import { LancamentosBulkBar } from "./LancamentosBulkBar";
import { excluirLancamentos } from "./excluirLancamentos";
import { LancamentosGroupRow } from "./LancamentosGroupRow";
import { SortableTH } from "./LancamentosSortableTH";
import { LancamentosItemRow } from "./LancamentosItemRow";
import { LancamentosListaMobile } from "./LancamentosListaMobile";
import { useRegistrarPagamento } from "@/components/pagamento/RegistrarPagamento";
import {
  isOverdue,
  montarLinhasAgrupadas,
  rowKey,
  separarPorSemana,
  stripParcelaSuffix,
  type FlatRow,
  semTaxaDaVenda,
} from "./lancamentosRows";
import { useParcelasDosGrupos } from "../hooks/useParcelasDosGrupos";
import { Skeleton } from "@/components/ui/skeleton";
interface Props {
  resumo: LancamentosResumo;
  filters: LancamentosFilters;
  onFiltersChange: (next: LancamentosFilters) => void;
  onMutated: () => void;
  /** Lançamento a abrir de saída (vindo de um link direto). */
  detalheInicial?: Lancamento | null;
}

type SortKey = "data" | "descricao" | "valor" | "categoria" | "projeto" | "status";
interface SortState {
  key: SortKey;
  dir: "asc" | "desc";
}

const ROW_HEIGHT = 56;

export function LancamentosTable({ resumo, filters, onFiltersChange, onMutated, detalheInicial }: Props) {
  const { canEdit } = useFeatureAccess("financeiro");
  const aux = useLancamentosFiltersData();
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();

  const [sort, setSort] = useState<SortState>({ key: "data", dir: "desc" });

  // Filtro, ordenação e paginação rodam no banco (spec 033). A tabela só renderiza.
  const paginated = useLancamentosPaginados({ filters, sortKey: sort.key, sortDir: sort.dir });
  const items = paginated.data;
  const loading = paginated.isLoading;
  const comAnexo = useLancamentosComAnexo(items);

  // "Nenhum lançamento ainda" só quando vê tudo e sem filtro; senão é recorte.
  const hasActiveFilters =
    filters.search.trim() !== "" ||
    filters.tipo !== "todos" ||
    filters.status !== "todos" ||
    filters.periodo !== "tudo" ||
    filters.categorias.length > 0 ||
    filters.projetos.length > 0 ||
    filters.clientes.length > 0 ||
    filters.fornecedores.length > 0 ||
    filters.formasPagamento.length > 0 ||
    filters.valorMin.trim() !== "" ||
    filters.valorMax.trim() !== "" ||
    filters.semAnexo;

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [grouped, setGrouped] = useState<boolean>(() => localStorage.getItem("lancamentos.grouped") !== "false");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const [deleteTarget, setDeleteTarget] = useState<Lancamento | null>(null);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<Lancamento[] | null>(null);
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [detailTarget, setDetailTarget] = useState<Lancamento | null>(null);
  // Link direto (?lancamento=id): quem lê a URL é a aba, que entrega a linha aqui.
  useEffect(() => {
    if (detalheInicial) setDetailTarget(detalheInicial);
  }, [detalheInicial]);
  const [editTarget, setEditTarget] = useState<Lancamento | null>(null);
  const [editTransferencia, setEditTransferencia] = useState<Lancamento | null>(null);

  const refetchAll = () => {
    invalidateLancamentos(queryClient);
    onMutated();
  };

  useEffect(() => {
    localStorage.setItem("lancamentos.grouped", String(grouped));
  }, [grouped]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const toggleGroupSelection = (groupItems: Lancamento[]) => {
    const allSel = groupItems.every((i) => selected.has(rowKey(i)));
    setSelected((prev) => {
      const next = new Set(prev);
      for (const i of groupItems) {
        if (allSel) next.delete(rowKey(i));
        else next.add(rowKey(i));
      }
      return next;
    });
  };

  useEffect(() => {
    setSelected(new Set());
  }, [filters]);

  // Grupo expandido mostra o plano inteiro, não só as parcelas do período (BEZ-442).
  const parcelasDoPlano = useParcelasDosGrupos([...expandedGroups]);

  const flatRows = useMemo((): FlatRow[] => {
    const linhas = grouped
      ? montarLinhasAgrupadas(items, expandedGroups, parcelasDoPlano)
      : items.map((l) => ({ kind: "item" as const, data: l, isChild: false }));
    return sort.key === "data" ? separarPorSemana(linhas) : linhas;
  }, [items, grouped, expandedGroups, parcelasDoPlano, sort.key]);

  const allGroupIds = useMemo(
    () => flatRows.filter((r): r is Extract<FlatRow, { kind: "group" }> => r.kind === "group").map((r) => r.groupId),
    [flatRows]
  );
  const allExpanded = allGroupIds.length > 0 && allGroupIds.every((id) => expandedGroups.has(id));
  const gruposResumo = useGruposParcelaResumo(allGroupIds);

  const toggleExpandAll = () => setExpandedGroups(allExpanded ? new Set() : new Set(allGroupIds));

  const allSelected = items.length > 0 && items.every((l) => selected.has(rowKey(l)));
  const someSelected = items.some((l) => selected.has(rowKey(l)));

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(items.map((l) => rowKey(l))));
  };

  const toggleRow = (l: Lancamento) => {
    const k = rowKey(l);
    const next = new Set(selected);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setSelected(next);
  };

  const selectedRows = useMemo(() => items.filter((l) => selected.has(rowKey(l))), [items, selected]);

  const headerSort = (key: SortKey) => {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
  };

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sort.key !== k) return <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden />;
    return sort.dir === "asc" ? (
      <ChevronUp className="h-3.5 w-3.5 opacity-60" aria-hidden />
    ) : (
      <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden />
    );
  };

  // Data real + conta do pagamento: diálogo único em RegistrarPagamento.
  const pagamento = useRegistrarPagamento({ onDone: () => refetchAll() });

  const setStatus = async (l: Lancamento, novoStatus: string, data?: string) => {
    if (l.tipo === "transferencia") {
      const { error } = await supabase.rpc("rpc_editar_transferencia", {
        p_id: l.id,
        p_conta_origem_id: l.conta_id,
        p_conta_destino_id: l.contraparte_id,
        p_valor: l.valor,
        p_data: l.data_vencimento,
        p_descricao: l.descricao || null,
        p_status: novoStatus,
        p_observacao: null,
      } as never);
      if (error) {
        toast.error("Falha ao atualizar status", {
          description: getSafeErrorMessage(error, "Tente novamente em instantes."),
        });
        return;
      }
      toast.success("Status atualizado");
      refetchAll();
      return;
    }
    const isPaying =
      (l.tipo === "receita" && (novoStatus === "Recebido" || novoStatus === "Recebida")) ||
      (l.tipo === "despesa" && novoStatus === "Pago");
    if (isPaying) {
      pagamento.abrir({ l, novoStatus, data });
      return;
    }
    const table = l.tipo === "receita" ? "receitas" : "despesas";
    const dataField = l.tipo === "receita" ? "data_recebimento" : "data_pagamento";
    const normalized = l.tipo === "receita" && novoStatus === "Recebida" ? "Recebido" : novoStatus;
    const payload: Record<string, unknown> = { status: normalized, [dataField]: null };
    const { error } = await supabase
      .from(table)
      .update(payload as never)
      .eq("id", l.id);
    if (error) {
      toast.error("Não foi possível atualizar o status", {
        description: getSafeErrorMessage(error, "Tente de novo em instantes."),
      });
      return;
    }
    toast.success("Status atualizado");
    refetchAll();
  };

  const markItemsPaid = (rows: Lancamento[]) => pagamento.abrir(rows, () => setSelected(new Set()));

  const bulkMarkPaid = () => {
    if (selectedRows.length === 0) return;
    markItemsPaid(selectedRows);
  };

  // Exclusão é sempre soft (rpc_soft_delete) e oferece "Desfazer" no toast. Antes era
  // DELETE físico: sem volta e sem trilha (diagnóstico 2026-11-07, B4).
  const desfazerExclusao = async (rows: Lancamento[]) => {
    const results = await Promise.all(
      rows
        .filter((l) => l.tipo !== "transferencia")
        .map((l) => restaurar(l.tipo === "receita" ? "receitas" : "despesas", l.id))
    );
    if (results.some(Boolean)) {
      toast.error("Não foi possível desfazer", { description: "Tente de novo em instantes." });
      return;
    }
    toast.success(rows.length === 1 ? "Lançamento restaurado" : `${rows.length} lançamentos restaurados`);
    refetchAll();
  };

  const avisarExcluido = (rows: Lancamento[], titulo: string) => {
    const reversiveis = rows.filter((l) => l.tipo !== "transferencia");
    if (!reversiveis.length) {
      toast.success(titulo);
      return;
    }
    toast.success(titulo, { action: { label: "Desfazer", onClick: () => void desfazerExclusao(reversiveis) } });
  };

  const deleteItems = async (marcados: Lancamento[]) => {
    const rows = semTaxaDaVenda(marcados);
    const { excluidos, falhas, erro } = await excluirLancamentos(rows);
    if (excluidos > 0) refetchAll();
    if (falhas === 0) {
      avisarExcluido(rows, `${excluidos} excluído(s)`);
      return;
    }
    toast.error(`Falha ao excluir ${falhas} de ${rows.length} lançamento(s)`, {
      description: getSafeErrorMessage(erro, "Sem permissão ou já removidos. Recarregue a lista e confira."),
    });
  };

  const bulkDelete = async () => {
    if (selectedRows.length === 0) return;
    await deleteItems(selectedRows);
    setSelected(new Set());
    setBulkConfirm(false);
  };

  const confirmDeleteGroup = async () => {
    if (!deleteGroupTarget) return;
    setDeleteGroupTarget(null);
    await deleteItems(deleteGroupTarget);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const alvo = deleteTarget;
    const ehTransferencia = alvo.tipo === "transferencia";
    setDeleteTarget(null);
    const { excluidos, erro } = await excluirLancamentos([alvo]);
    if (excluidos === 0) {
      toast.error(ehTransferencia ? "Não foi possível excluir" : "Falha ao excluir", {
        description: getSafeErrorMessage(erro, "Sem permissão ou já removido. Recarregue a lista e confira."),
      });
      return;
    }
    avisarExcluido([alvo], ehTransferencia ? "Transferência excluída" : "Lançamento excluído");
    refetchAll();
  };

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });
  const virtualItems = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();
  const paddingTop = virtualItems.length ? virtualItems[0].start : 0;
  const paddingBottom = virtualItems.length ? totalSize - virtualItems[virtualItems.length - 1].end : 0;

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [filters, sort, grouped]);

  const cellTextSize = "text-sm";
  const cellPad = TABLE_CELL_DENSE_CLASS;
  const colCount = canEdit ? 8 : 7;

  return (
    <div className="space-y-3">
      <LancamentosFilterBar
        filters={filters}
        onChange={(patch) => onFiltersChange({ ...filters, ...patch })}
        onReset={() => onFiltersChange(defaultFilters)}
        categorias={aux.categorias.map((c) => ({ value: c.id, label: c.nome }))}
        projetos={aux.projetos.map((p) => ({ value: p.id, label: p.nome }))}
        clientes={aux.clientes.map((c) => ({ value: c.id, label: c.nome }))}
        fornecedores={aux.fornecedores.map((f) => ({ value: f.id, label: f.nome }))}
        total={resumo.totalCount}
        visible={items.length}
        grouped={grouped}
        allGroupIds={allGroupIds}
        allExpanded={allExpanded}
        onToggleGrouped={() => {
          setGrouped((v) => !v);
          setExpandedGroups(new Set());
        }}
        onToggleExpandAll={toggleExpandAll}
      />

      <LancamentosBulkBar
        count={selected.size}
        canEdit={canEdit}
        onMarkPaid={bulkMarkPaid}
        onDelete={() => setBulkConfirm(true)}
        onClear={() => setSelected(new Set())}
      />

      {isMobile ? (
        <LancamentosListaMobile
          items={items}
          loading={loading}
          temFiltro={hasActiveFilters}
          canEdit={canEdit}
          comAnexo={(l) => temAnexo(comAnexo, l)}
          isPaid={isPaidStatus}
          isOverdue={isOverdue}
          onOpen={setDetailTarget}
          onMarkPaid={(l) => void setStatus(l, l.tipo === "receita" ? "Recebido" : "Pago")}
          onDelete={setDeleteTarget}
          hasNextPage={!!paginated.hasNextPage}
          isFetchingNextPage={paginated.isFetchingNextPage}
          onLoadMore={() => void paginated.fetchNextPage()}
        />
      ) : (
        <div className="rounded-xl border border-black/10 bg-white overflow-hidden">
          <div ref={scrollRef} className="overflow-auto" style={{ maxHeight: "min(70dvh, 720px)" }}>
            <table className="min-w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white z-10 shadow-[0_1px_0_rgba(0,0,0,0.06)]">
                <tr className="text-sm">
                  {canEdit && (
                    <th className={cn(TABLE_HEAD_CLASS, "h-11 w-[48px] px-3")}>
                      <Checkbox
                        checked={allSelected ? true : someSelected ? "indeterminate" : false}
                        onCheckedChange={toggleAll}
                        aria-label="Selecionar todos"
                      />
                    </th>
                  )}
                  <SortableTH
                    label="Data"
                    k="data"
                    sort={sort}
                    onSort={headerSort}
                    icon={<SortIcon k="data" />}
                    className="min-w-[90px]"
                  />
                  <SortableTH
                    label="Descrição"
                    k="descricao"
                    sort={sort}
                    onSort={headerSort}
                    icon={<SortIcon k="descricao" />}
                    className="min-w-[200px]"
                  />
                  <SortableTH
                    label="Categoria"
                    k="categoria"
                    sort={sort}
                    onSort={headerSort}
                    icon={<SortIcon k="categoria" />}
                    className="min-w-[110px]"
                  />
                  <SortableTH
                    label="Projeto"
                    k="projeto"
                    sort={sort}
                    onSort={headerSort}
                    icon={<SortIcon k="projeto" />}
                    className="min-w-[120px]"
                  />
                  <SortableTH
                    label="Valor"
                    k="valor"
                    sort={sort}
                    onSort={headerSort}
                    icon={<SortIcon k="valor" />}
                    className="min-w-[110px] text-right"
                  />
                  <SortableTH
                    label="Situação"
                    k="status"
                    sort={sort}
                    onSort={headerSort}
                    icon={<SortIcon k="status" />}
                    className="min-w-[90px]"
                  />
                  <th className={cn(TABLE_HEAD_CLASS, "h-11 w-[60px] px-3")} />
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  Array.from({ length: 9 }, (_, i) => (
                    <tr key={i} className="border-b">
                      {Array.from({ length: colCount }, (_, j) => (
                        <td key={j} className="h-11 px-3">
                          <Skeleton className="h-3.5 w-3/4" />
                          {i + j === 0 && <span className="sr-only">Carregando lançamentos</span>}
                        </td>
                      ))}
                    </tr>
                  ))
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={colCount}>
                      <div className="flex flex-col items-center gap-3 py-12 text-center">
                        <ArrowDownCircle className="h-8 w-8 text-muted-foreground/30" />
                        <p className="text-sm font-medium text-muted-foreground">
                          {hasActiveFilters ? "Nenhum lançamento com esses filtros" : "Nenhum lançamento ainda"}
                        </p>
                        <p className="text-xs text-muted-foreground/70">
                          {hasActiveFilters
                            ? "Ajuste os filtros ou amplie o período"
                            : "Crie uma receita ou despesa para começar"}
                        </p>
                        {hasActiveFilters &&
                          (filters.periodo !== "tudo" ? (
                            <button
                              onClick={() =>
                                onFiltersChange({ ...filters, periodo: "tudo", customFrom: null, customTo: null })
                              }
                              className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                            >
                              Ver todo o período
                            </button>
                          ) : (
                            <button
                              onClick={() => onFiltersChange(defaultFilters)}
                              className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                            >
                              Limpar filtros
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ) : (
                  <>
                    {paddingTop > 0 && (
                      <tr aria-hidden>
                        <td colSpan={colCount} style={{ height: paddingTop, padding: 0 }} />
                      </tr>
                    )}
                    {virtualItems.map((vi) => {
                      const row = flatRows[vi.index];
                      if (row.kind === "semana") {
                        return (
                          <tr key={row.id} data-index={vi.index} ref={virtualizer.measureElement}>
                            <th
                              scope="rowgroup"
                              colSpan={colCount}
                              className="border-b border-black/5 bg-muted/40 px-3 py-2 text-left text-xs font-medium text-muted-foreground"
                            >
                              {row.rotulo}
                            </th>
                          </tr>
                        );
                      }
                      if (row.kind === "group") {
                        return (
                          <LancamentosGroupRow
                            key={`group-${row.groupId}`}
                            groupId={row.groupId}
                            items={row.items}
                            resumo={gruposResumo.get(row.groupId)}
                            isExpanded={expandedGroups.has(row.groupId)}
                            canEdit={canEdit}
                            selected={selected}
                            cellPad={cellPad}
                            cellTextSize={cellTextSize}
                            measureRef={virtualizer.measureElement}
                            dataIndex={vi.index}
                            isPaidStatus={isPaidStatus}
                            rowKey={rowKey}
                            stripParcelaSuffix={stripParcelaSuffix}
                            onToggle={() => toggleGroup(row.groupId)}
                            onToggleSelection={toggleGroupSelection}
                            onMarkPaid={markItemsPaid}
                            onDeleteGroup={setDeleteGroupTarget}
                          />
                        );
                      }
                      return (
                        <LancamentosItemRow
                          key={rowKey(row.data)}
                          l={row.data}
                          isChild={row.isChild}
                          isSel={selected.has(rowKey(row.data))}
                          comAnexo={temAnexo(comAnexo, row.data)}
                          canEdit={canEdit}
                          cellPad={cellPad}
                          cellTextSize={cellTextSize}
                          measureRef={virtualizer.measureElement}
                          dataIndex={vi.index}
                          isOverdue={isOverdue}
                          getDisplayDate={getDisplayDate}
                          rowKey={rowKey}
                          onToggleRow={toggleRow}
                          onRowClick={(l) =>
                            l.tipo === "transferencia" ? setEditTransferencia(l) : setDetailTarget(l)
                          }
                          onEdit={(l) => (l.tipo === "transferencia" ? setEditTransferencia(l) : setEditTarget(l))}
                          onDelete={setDeleteTarget}
                          onStatusChange={setStatus}
                        />
                      );
                    })}
                    {paddingBottom > 0 && (
                      <tr aria-hidden>
                        <td colSpan={colCount} style={{ height: paddingBottom, padding: 0 }} />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {paginated.hasNextPage && (
            <div className="border-t border-black/10 bg-white px-4 py-3 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => paginated.fetchNextPage()}
                loading={paginated.isFetchingNextPage}
                className="text-xs"
              >
                Carregar mais
              </Button>
            </div>
          )}
        </div>
      )}

      <LancamentoDetailSheet
        lancamento={detailTarget}
        open={detailTarget !== null}
        onOpenChange={(v) => !v && setDetailTarget(null)}
        onDelete={(l) => {
          setDetailTarget(null);
          setDeleteTarget(l);
        }}
        onEditInTab={(l) => {
          setDetailTarget(null);
          setEditTarget(l);
        }}
        onGroupChanged={refetchAll}
        onSelect={setDetailTarget}
        onRegistrarPagamento={(l, data) => {
          setDetailTarget(null);
          void setStatus(l, l.tipo === "receita" ? "Recebido" : "Pago", data);
        }}
      />

      {editTarget && (
        <LancamentoFormDialog
          open
          onOpenChange={(v) => !v && setEditTarget(null)}
          tipo={editTarget.tipo}
          lancamento={editTarget}
          onSaved={() => {
            setEditTarget(null);
            refetchAll();
          }}
        />
      )}

      <TransferenciaFormDialog
        open={editTransferencia !== null}
        onOpenChange={(v) => !v && setEditTransferencia(null)}
        transferencia={editTransferencia}
        onSaved={() => {
          setEditTransferencia(null);
          refetchAll();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Excluir ${deleteTarget?.tipo === "receita" ? "receita" : deleteTarget?.tipo === "transferencia" ? "transferência" : "despesa"}`}
        itemName={deleteTarget?.descricao || undefined}
        description={
          deleteTarget?.tipo === "transferencia"
            ? "A transferência sai das duas contas. Esta exclusão não tem desfazer."
            : deleteTarget?.grupo_parcela
              ? "Esta é uma parcela de um grupo. Apenas esta parcela será excluída. Dá para desfazer logo em seguida."
              : "Dá para desfazer logo em seguida, pelo aviso que aparece."
        }
        confirmText="Excluir"
        variant="destructive"
      />

      <ConfirmDialog
        open={bulkConfirm}
        onOpenChange={setBulkConfirm}
        onConfirm={bulkDelete}
        title={`Excluir ${selectedRows.length} lançamento(s)?`}
        description="Dá para desfazer logo em seguida, pelo aviso que aparece."
        confirmText="Excluir todos"
        variant="destructive"
      />

      {pagamento.dialog}

      <ConfirmDialog
        open={deleteGroupTarget !== null}
        onOpenChange={(v) => !v && setDeleteGroupTarget(null)}
        onConfirm={confirmDeleteGroup}
        title={`Excluir grupo inteiro (${deleteGroupTarget?.length ?? 0} parcelas)?`}
        description="Todas as parcelas do grupo serão excluídas. Dá para desfazer logo em seguida."
        confirmText="Excluir grupo"
        variant="destructive"
      />
    </div>
  );
}
