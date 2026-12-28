import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { normalizar } from "@/lib/ajudaBusca";
import { cn } from "@/lib/utils";
import { formatDate, formatNumber } from "@/lib/format";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { saldoMaterial } from "@/lib/obras";
import { useObraEtapas } from "@/pages/obras/hooks/useObraFrentes";
import {
  useObraEstoque,
  useDeleteMaterial,
  useDeleteMovimento,
  type MaterialComMovimentos,
  type MovimentoRow,
} from "@/pages/obras/hooks/useObraEstoque";
import { RowActions } from "@/components/data/RowActions";
import { MovimentoEmLinha } from "./MovimentoEmLinha";
import { MaterialMovDialog } from "./MaterialMovDialog";
import { ListaViva } from "@/components/motion/ListaViva";

interface Props {
  obraId: string;
  canEdit: boolean;
  busca: string;
  /** Formulário de movimento novo: quem abre é a barra da aba Compras. */
  criando: boolean;
  aoFecharCriacao: () => void;
}

/** Etapas em que o material foi usado ou entrou, sem repetir. */
function etapasDoMaterial(material: MaterialComMovimentos, nome: Map<string, string>): string {
  const nomes = material.movimentos.map((m) => m.obra_frente_id && nome.get(m.obra_frente_id)).filter(Boolean);
  return [...new Set(nomes)].join(", ");
}

/** Estoque da obra: o que entrou, o que foi aplicado e o saldo de cada material, com os movimentos na linha aberta. */
export function ObraEstoqueTab({ obraId, canEdit, busca, criando, aoFecharCriacao }: Props) {
  const formatCurrency = useMoneyMask();
  const { data: materiais = [], isPending, error } = useObraEstoque(obraId);
  const { data: frentes = [] } = useObraEtapas(obraId);
  const delMaterial = useDeleteMaterial(obraId);
  const delMov = useDeleteMovimento(obraId);

  const [editando, setEditando] = useState<MovimentoRow | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [emLinha, setEmLinha] = useState<string | null>(null);
  const [confirmDelMaterial, setConfirmDelMaterial] = useState<MaterialComMovimentos | null>(null);
  const [confirmDelMov, setConfirmDelMov] = useState<MovimentoRow | null>(null);

  const frenteNome = useMemo(() => new Map(frentes.map((f) => [f.id, f.nome])), [frentes]);

  // "Dinheiro do cliente parado no canteiro": soma dos saldos valorizados.
  const totalParado = useMemo(
    () => materiais.reduce((acc, m) => acc + (saldoMaterial(m.movimentos).valorParado ?? 0), 0),
    [materiais]
  );
  const termo = normalizar(busca.trim());
  const visiveis = termo ? materiais.filter((m) => normalizar(m.nome).includes(termo)) : materiais;

  const movimentar = (id: string) => {
    const fecha = emLinha === id;
    setEmLinha(fecha ? null : id);
    if (!fecha) setAberto(id);
  };

  const quantidade = (valor: number, m: MaterialComMovimentos) => `${formatNumber(valor, 3)} ${m.unidade}`;
  const colunas: ColumnDef<MaterialComMovimentos>[] = [
    {
      key: "material",
      header: "Material",
      mobile: "title",
      getSortValue: (m) => m.nome,
      cell: (m) => (
        <span>
          <span className="font-medium text-ink">{m.nome}</span>
          {m.categoria && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{m.categoria}</span>}
        </span>
      ),
    },
    {
      key: "entrou",
      header: "Entrou",
      align: "end",
      className: "tabular-nums",
      cell: (m) => quantidade(saldoMaterial(m.movimentos).comprado, m),
    },
    {
      key: "aplicado",
      header: "Aplicado",
      align: "end",
      className: "tabular-nums",
      cell: (m) => quantidade(saldoMaterial(m.movimentos).aplicado, m),
    },
    {
      key: "saldo",
      header: "Saldo",
      align: "end",
      mobile: "subtitle",
      className: "tabular-nums",
      cell: (m) => {
        const { saldo, valorParado } = saldoMaterial(m.movimentos);
        return (
          <span className={cn("font-medium", saldo < 0 ? "text-danger-strong" : "text-ink")}>
            {quantidade(saldo, m)}
            {valorParado != null && saldo !== 0 && (
              <span className="block text-xs font-normal text-muted-foreground">{formatCurrency(valorParado)}</span>
            )}
          </span>
        );
      },
    },
    { key: "etapa", header: "Etapa", cell: (m) => etapasDoMaterial(m, frenteNome) || "-" },
    ...(canEdit
      ? [
          {
            key: "acoes",
            header: <span className="sr-only">Ações</span>,
            align: "end",
            mobile: "trailing",
            cell: (m) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  aria-expanded={emLinha === m.id}
                  aria-label={`Movimentar ${m.nome}`}
                  onClick={() => movimentar(m.id)}
                >
                  Movimentar
                </Button>
                <RowActions
                  label={m.nome}
                  actions={[
                    {
                      label: "Excluir material",
                      icon: Trash2,
                      onClick: () => setConfirmDelMaterial(m),
                      destructive: true,
                    },
                  ]}
                />
              </div>
            ),
          } satisfies ColumnDef<MaterialComMovimentos>,
        ]
      : []),
  ];

  const movimentos = (m: MaterialComMovimentos) => (
    <div className="space-y-2">
      {emLinha === m.id && <MovimentoEmLinha obraId={obraId} material={m} onFechar={() => setEmLinha(null)} />}
      {m.movimentos.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum movimento ainda.</p>
      ) : (
        <ListaViva as="ul" className="divide-y divide-border">
          {m.movimentos.map((mv) => {
            const isEntrada = mv.tipo === "entrada";
            return (
              <li key={mv.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  {isEntrada ? (
                    <ArrowDownToLine className="h-3.5 w-3.5 shrink-0 text-positive" />
                  ) : (
                    <ArrowUpFromLine className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="text-ink">
                    {isEntrada ? "Entrada" : "Baixa"} {quantidade(Number(mv.quantidade), m)}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[
                      formatDate(mv.data),
                      mv.obra_frente_id && frenteNome.get(mv.obra_frente_id),
                      isEntrada &&
                        mv.valor_unitario != null &&
                        `${formatCurrency(Number(mv.valor_unitario))}/${m.unidade}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {canEdit && (
                  <RowActions
                    label={`${isEntrada ? "entrada" : "baixa"} de ${formatDate(mv.data)}`}
                    actions={[
                      { label: "Editar", icon: Pencil, onClick: () => setEditando(mv) },
                      { label: "Excluir", icon: Trash2, onClick: () => setConfirmDelMov(mv), destructive: true },
                    ]}
                  />
                )}
              </li>
            );
          })}
        </ListaViva>
      )}
    </div>
  );

  return (
    <section aria-labelledby="titulo-estoque-obra" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="titulo-estoque-obra" className="text-base font-semibold text-ink">
          Estoque da obra
        </h2>
        {materiais.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Comprado ainda não aplicado{" "}
            <span className="font-medium tabular-nums text-ink">{formatCurrency(totalParado)}</span>
          </p>
        )}
      </div>

      {!isPending && !error && materiais.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="Nenhum material ainda"
          description="Registre o material que entrou (comprado) e o que foi aplicado na obra. O saldo mostra o que ainda está no canteiro."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card max-md:border-0 max-md:bg-transparent">
          <DataTable
            columns={colunas}
            data={{ rows: visiveis, isPending, error }}
            rowKey={(m) => m.id}
            loadingRows={3}
            onRowClick={(m) => {
              setAberto(aberto === m.id ? null : m.id);
              setEmLinha(null);
            }}
            ignoreInteractiveRowClicks
            rowLabel={(m) => `Movimentos de ${m.nome}`}
            expandedIds={new Set(aberto ? [aberto] : [])}
            renderExpanded={movimentos}
            emptyMessage="Nenhum material com esse nome."
          />
        </div>
      )}

      {(criando || editando) && (
        <MaterialMovDialog
          open
          onOpenChange={(v) => {
            if (v) return;
            setEditando(null);
            aoFecharCriacao();
          }}
          obraId={obraId}
          materiais={materiais}
          frentes={frentes}
          movInicial={editando}
        />
      )}

      <ConfirmDialog
        open={!!confirmDelMaterial}
        onOpenChange={(v) => !v && setConfirmDelMaterial(null)}
        onConfirm={async () => {
          if (!confirmDelMaterial) return;
          await delMaterial.mutateAsync(confirmDelMaterial.id);
          setConfirmDelMaterial(null);
        }}
        title="Excluir material?"
        itemName={confirmDelMaterial?.nome}
        description="O material e seus movimentos saem do estoque. Despesas já lançadas na conta não são afetadas."
        variant="destructive"
        confirmText="Excluir"
        loading={delMaterial.isPending}
      />

      <ConfirmDialog
        open={!!confirmDelMov}
        onOpenChange={(v) => !v && setConfirmDelMov(null)}
        onConfirm={async () => {
          if (!confirmDelMov) return;
          await delMov.mutateAsync(confirmDelMov.id);
          setConfirmDelMov(null);
        }}
        title="Excluir movimento?"
        description="O movimento sai do estoque e o saldo é recalculado."
        variant="destructive"
        confirmText="Excluir"
        loading={delMov.isPending}
      />
    </section>
  );
}
