import { ImportarContatosDialog } from "@/components/ImportarContatosDialog";
import { useState, useMemo, useCallback, useEffect } from "react";
import { ArrowUpDown, Download, FileSpreadsheet, Link2, Pencil, Plus, Star, Trash2, Truck, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/data/RowActions";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { PilarPage } from "@/components/PilarPage";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MultiSelectFilter } from "@/components/filters/MultiSelectFilter";
import { FilterBar } from "@/components/filters/FilterBar";
import { filterTriggerClass } from "@/components/filters/filterStyles";
import { Badge } from "@/components/ui/badge";
import type { LinhaFornecedor } from "./exportarFornecedores";
import { ExportarFornecedoresDialog } from "./ExportarFornecedoresDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { formatCNPJ, formatPhone, onlyDigits } from "@/lib/maskUtils";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePropostasNaoVinculadas } from "@/hooks/useFornecedorDetalhe";
import { formatarNota } from "@/lib/cotacaoConvite";
import { useResumoFornecedores } from "./useResumoFornecedores";
import { useResumoEntregas } from "./entregas";
import { EntregaResumida } from "./EntregaResumida";
import { PainelFornecedor } from "./PainelFornecedor";
import { ReconciliarDialog } from "./ReconciliarDialog";
import { FornecedorFormDialog } from "./FornecedorFormDialog";
import { CATEGORIAS_SUGERIDAS, juntarCategorias, SEM_CATEGORIA } from "./formulario";
import { softDelete, restaurar } from "@/lib/softDelete";

import { useAbrirCard, useAcomodar, useAdiantarDetalhe } from "@/components/motion/cardVoador";
import { CONTAINER_TELA_DADOS } from "@/lib/shellLayout";

interface Fornecedor extends LinhaFornecedor {
  id: string;
}

/** Ordens do menu. O clique no cabeçalho usa o mesmo estado e pode inverter qualquer uma. */
const ORDENS: Record<string, string> = {
  "comprado.desc": "comprado no ano",
  "nome.asc": "nome",
  "entrega.desc": "maior atraso",
  "nota.desc": "melhor nota",
};
const ORDEM_PADRAO = "comprado.desc";
const ORDENS_VALIDAS = ["comprado", "nome", "entrega", "nota"].flatMap((c) => [`${c}.asc`, `${c}.desc`]);

/** Categorias com atalho na barra; as outras ficam no filtro "Categorias". */
const ATALHOS = 4;
/** Chips por linha da tabela: acima disso, "+n". */
const CHIPS_NA_LINHA = 2;

const carregarDetalhe = () => import("@/pages/fornecedores/[id]");

export default function Fornecedores() {
  usePageTitle("Fornecedores");
  const { can } = usePermissions();
  const podeExcluir = can("obras", "delete");
  const abrirCard = useAbrirCard();
  useAdiantarDetalhe(carregarDetalhe);
  // Decisão de produto: fornecedor é cadastro global da empresa, mas a porta de
  // gerência vive no módulo Obra (é onde ele mais se usa: cotação e conta da obra).
  // Por isso o gate é "obras". O escritório continua gerenciando o mesmo cadastro
  // pelo SupplierManager embutido no fluxo de despesa (gated por "financeiro").
  const canEdit = can("obras", "edit");
  const [reconciliarOpen, setReconciliarOpen] = useState(false);
  const [importando, setImportando] = useState(false);

  const ano = new Date().getFullYear();
  const { data: compras, isPending: somandoCompras } = useResumoFornecedores(ano);
  const entregas = useResumoEntregas();
  const dinheiro = useMoneyMask();
  const [catalogo, setCatalogo] = useState<string[]>([]);
  const [filtros, mudarFiltros] = useFiltrosNaUrl(
    { q: "", cat: "", ordem: ORDEM_PADRAO },
    { validos: { ordem: ORDENS_VALIDAS } }
  );
  const isMobile = useIsMobile();
  const [vendo, setVendo] = useState<Fornecedor | null>(null);
  const { data: nomesSoltos = [] } = usePropostasNaoVinculadas();
  const cotacoesSoltas = nomesSoltos.reduce((total, n) => total + n.propostas, 0);
  const searchTerm = filtros.q;
  const categoriasFiltro = useMemo(() => (filtros.cat ? filtros.cat.split("|") : []), [filtros.cat]);
  const [exportarOpen, setExportarOpen] = useState(false);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formulario, setFormulario] = useState<{ vez: number; fornecedor: Fornecedor | null }>({
    vez: 0,
    fornecedor: null,
  });
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [toDelete, setToDelete] = useState<{ id: string; nome: string } | null>(null);

  const fetchFornecedores = useCallback(async () => {
    const pagina = 500;
    const fornecedoresCarregados: Fornecedor[] = [];
    let offset = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("fornecedores")
        .select("*")
        .order("nome")
        .order("id")
        .range(offset, offset + pagina - 1);
      if (error) {
        setLoadError(true);
        setCarregou(true);
        toast.error("Não foi possível carregar os fornecedores", {
          description: getSafeErrorMessage(error, "Atualize a página em instantes."),
        });
        return;
      }
      fornecedoresCarregados.push(
        ...(data ?? []).map((f) => ({
          id: f.id,
          nome: f.nome,
          cnpj: f.cnpj ?? undefined,
          contato: f.contato ?? undefined,
          email: f.email ?? undefined,
          telefone: f.telefone ?? undefined,
          categorias: f.categorias ?? [],
        }))
      );
      if (!data || data.length < pagina) break;
      offset += pagina;
    }
    setLoadError(false);
    setFornecedores(fornecedoresCarregados);
    setCarregou(true);
  }, []);

  useEffect(() => {
    void fetchFornecedores();
  }, [fetchFornecedores]);

  const buscarCatalogo = useCallback(async () => {
    const { data } = await supabase.from("fornecedor_categorias").select("nome").order("nome");
    if (data) setCatalogo(data.map(({ nome }) => nome));
  }, []);

  useEffect(() => {
    void buscarCatalogo();
  }, [buscarCatalogo]);

  useAcomodar(carregou);

  const abrirFormulario = (fornecedor: Fornecedor | null) => {
    setFormulario(({ vez }) => ({ vez: vez + 1, fornecedor }));
    setIsDialogOpen(true);
  };
  const handleOpenNew = () => abrirFormulario(null);

  const handleDeleteClick = (f: Fornecedor, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setToDelete({ id: f.id, nome: f.nome });
    setConfirmDeleteOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!toDelete) return;
    const id = toDelete.id;
    // Soft delete (a RLS já esconde deleted_at da lista), com "Desfazer" no toast
    // como cliente/lead — o delete é recuperável (ACH-FOR-01).
    // Via RPC: a policy de SELECT esconde deletado, então UPDATE direto leva 42501.
    const error = await softDelete("fornecedores", id);
    if (error) {
      toast.error("Não foi possível excluir o fornecedor", {
        description: getSafeErrorMessage(error, "Tente de novo em instantes."),
      });
      return;
    }
    toast.success("Fornecedor excluído", {
      action: {
        label: "Desfazer",
        onClick: async () => {
          const restoreError = await restaurar("fornecedores", id);
          if (restoreError)
            toast.error("Não foi possível restaurar o fornecedor", {
              description: getSafeErrorMessage(restoreError, "Tente de novo em instantes."),
            });
          else {
            toast.success("Fornecedor restaurado");
            fetchFornecedores();
          }
        },
      },
    });
    setConfirmDeleteOpen(false);
    setToDelete(null);
    fetchFornecedores();
  };

  // BUG-A7-2: filter by nome, CNPJ (digits or formatted) and email
  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const termDigits = onlyDigits(term);
    return fornecedores.filter((f) => {
      if (
        categoriasFiltro.length &&
        !categoriasFiltro.some((categoria) =>
          categoria === SEM_CATEGORIA ? !f.categorias.length : f.categorias.includes(categoria)
        )
      )
        return false;
      if (!term) return true;
      if (f.nome.toLowerCase().includes(term)) return true;
      const cnpjDigits = onlyDigits(f.cnpj ?? "");
      if (cnpjDigits && termDigits && cnpjDigits.includes(termDigits)) return true;
      if (formatCNPJ(cnpjDigits).includes(term)) return true;
      if ((f.email ?? "").toLowerCase().includes(term)) return true;
      return false;
    });
  }, [fornecedores, searchTerm, categoriasFiltro]);

  const categorias = useMemo(
    () => juntarCategorias([...CATEGORIAS_SUGERIDAS, ...catalogo, ...fornecedores.flatMap((f) => f.categorias)]),
    [catalogo, fornecedores]
  );
  const opcoesCategoria = categorias.map((categoria) => ({ value: categoria, label: categoria }));

  // As mais usadas primeiro. A posição não muda ao marcar, para o atalho não fugir do cursor.
  const atalhos = useMemo(() => {
    const usos = new Map<string, number>();
    for (const c of fornecedores.flatMap((f) => f.categorias)) usos.set(c, (usos.get(c) ?? 0) + 1);
    return [...usos]
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b, "pt-BR"))
      .slice(0, ATALHOS)
      .map(([categoria]) => categoria);
  }, [fornecedores]);

  const alternarCategoria = (categoria: string) =>
    mudarFiltros({
      cat: (categoriasFiltro.includes(categoria)
        ? categoriasFiltro.filter((c) => c !== categoria)
        : [...categoriasFiltro, categoria]
      ).join("|"),
    });

  const columns: ColumnDef<Fornecedor>[] = [
    {
      key: "nome",
      mobile: "title",
      header: "Fornecedor",
      className: "font-medium",
      getSortValue: (f) => f.nome.toLowerCase(),
      cell: (f) => (
        <>
          <span data-voa={f.id}>{f.nome}</span>
          {(f.contato || f.telefone) && (
            <span className="block text-xs font-normal text-muted-foreground">
              {[f.contato, f.telefone && formatPhone(f.telefone)].filter(Boolean).join(" · ")}
            </span>
          )}
        </>
      ),
    },
    {
      key: "categorias",
      header: "Categorias",
      mobile: "subtitle",
      cell: (f) =>
        f.categorias.length ? (
          <span className="flex flex-wrap gap-1">
            {f.categorias.slice(0, CHIPS_NA_LINHA).map((categoria) => (
              <Badge key={categoria} variant="secondary" className="font-medium">
                {categoria}
              </Badge>
            ))}
            {f.categorias.length > CHIPS_NA_LINHA && (
              <Badge variant="neutral" className="font-medium" title={f.categorias.slice(CHIPS_NA_LINHA).join(", ")}>
                +{f.categorias.length - CHIPS_NA_LINHA}
              </Badge>
            )}
          </span>
        ) : (
          <Badge variant="warning" className="font-medium">
            Sem categoria
          </Badge>
        ),
    },
    {
      key: "comprado",
      header: `Comprado em ${ano}`,
      align: "end",
      className: "tabular-nums",
      getSortValue: (f) => compras?.get(f.id)?.comprado ?? 0,
      cell: (f) => {
        const c = compras?.get(f.id);
        return c?.comprado ? dinheiro(c.comprado) : <span className="text-muted-foreground">—</span>;
      },
    },
    {
      key: "onde",
      header: "Onde",
      className: "text-[13px] text-ink-soft",
      cell: (f) => {
        const n = compras?.get(f.id)?.obras ?? 0;
        return n > 0 ? `${n} ${n === 1 ? "obra" : "obras"}` : <span className="text-muted-foreground">—</span>;
      },
    },
    {
      key: "entrega",
      mobile: "badge",
      header: "Entrega x prometido",
      // Quem nunca entregou fica no fim; o pior atraso aparece primeiro na ordem decrescente.
      getSortValue: (f) => entregas.get(f.id)?.atrasoMedio ?? -1,
      cell: (f) => {
        const comprado = compras?.get(f.id)?.comprado;
        // O cartão do celular não tem a coluna de compras, e é por ela que a lista abre ordenada.
        return (
          <span className="flex gap-8">
            {isMobile && !!comprado && (
              <span>
                <span className="block text-xs text-muted-foreground">Comprado em {ano}</span>
                <span className="tabular-nums">{dinheiro(comprado)}</span>
              </span>
            )}
            <EntregaResumida resumo={entregas.get(f.id)} />
          </span>
        );
      },
    },
    {
      key: "nota",
      header: "Nota da equipe",
      align: "end",
      className: "tabular-nums",
      getSortValue: (f) => compras?.get(f.id)?.nota ?? 0,
      cell: (f) => {
        const nota = compras?.get(f.id)?.nota;
        return nota != null ? (
          <span className="inline-flex items-center gap-1">
            <Star className="h-3.5 w-3.5 fill-current text-warning-mid" aria-hidden />
            {formatarNota(nota)}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    ...(canEdit
      ? [
          {
            key: "acoes",
            mobile: "trailing" as const,
            header: <span className="sr-only">Ações</span>,
            align: "end" as const,
            cell: (f: Fornecedor) => (
              <RowActions
                label={f.nome}
                actions={[
                  { label: "Editar", icon: Pencil, onClick: () => abrirFormulario(f) },
                  {
                    label: "Excluir",
                    icon: Trash2,
                    destructive: true,
                    hidden: !podeExcluir,
                    onClick: () => handleDeleteClick(f),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  const [colunaOrdem, direcao] = filtros.ordem.split(".");
  const valorOrdem = columns.find((c) => c.key === colunaOrdem)?.getSortValue;
  const ordenados = valorOrdem
    ? [...filtered].sort((a, b) => {
        const [x, y] = [valorOrdem(a), valorOrdem(b)];
        const dif = typeof x === "string" ? x.localeCompare(String(y), "pt-BR") : x - Number(y);
        return (direcao === "desc" ? -dif : dif) || a.nome.localeCompare(b.nome, "pt-BR");
      })
    : filtered;
  const rotuloOrdem = ORDENS[filtros.ordem] ?? "pela coluna";
  const recortado = searchTerm.trim() !== "" || categoriasFiltro.length > 0;
  const contagem = recortado
    ? `${filtered.length} de ${fornecedores.length}`
    : `${fornecedores.length} ${fornecedores.length === 1 ? "fornecedor" : "fornecedores"}`;

  const emptyState = loadError ? (
    <EmptyState
      icon={Truck}
      title="Não foi possível carregar os fornecedores"
      description="Atualize a página em instantes."
      action={{ label: "Tentar de novo", variant: "outline", onClick: () => fetchFornecedores() }}
    />
  ) : fornecedores.length === 0 ? (
    <EmptyState
      icon={Truck}
      title="Nenhum fornecedor cadastrado"
      description="Crie o primeiro fornecedor para começar."
      action={can("obras", "create") ? { label: "Novo fornecedor", onClick: handleOpenNew } : undefined}
    />
  ) : (
    <EmptyState
      icon={Truck}
      title="Nenhum resultado encontrado"
      description="Ajuste a busca ou as categorias."
      action={{
        label: "Limpar filtros",
        variant: "outline",
        onClick: () => {
          mudarFiltros({ q: "", cat: "" });
        },
      }}
    />
  );

  return (
    <PilarPage
      className="md:overflow-y-hidden"
      containerClassName={CONTAINER_TELA_DADOS}
      title="Fornecedores"
      situacao={carregou && !loadError && <span className="tabular-nums">{contagem}</span>}
      acoes={
        canEdit
          ? [
              { label: "Importar planilha", icon: FileSpreadsheet, onClick: () => setImportando(true), noMenu: true },
              { label: "Reconciliar cotações", icon: Link2, onClick: () => setReconciliarOpen(true), noMenu: true },
            ]
          : undefined
      }
      search={{ value: searchTerm, onChange: (q) => mudarFiltros({ q }), placeholder: "Buscar por nome ou CNPJ" }}
      primaryAction={{
        label: "Novo fornecedor",
        onClick: handleOpenNew,
        icon: Plus,
        feature: "obras",
        dataTour: "onb-novo-fornecedor",
      }}
      toolbar={
        <FilterBar
          // O fundo do bloco fixo vai até a borda: senão os atalhos apareceriam do outro lado dele ao rolar.
          className="pr-0 md:pr-0"
          end={
            <div className="flex items-center gap-2 pr-4 md:pr-6">
              {/* No computador a contagem fica ao lado do título; no celular o título não tem esse espaço. */}
              {recortado && <span className="text-xs tabular-nums text-muted-foreground lg:hidden">{contagem}</span>}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" aria-label={`Ordenar: ${rotuloOrdem}`}>
                    <ArrowUpDown className="h-4 w-4 sm:mr-1.5" />
                    <span className="max-sm:hidden">Ordenar: {rotuloOrdem}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuRadioGroup value={filtros.ordem} onValueChange={(ordem) => mudarFiltros({ ordem })}>
                    {Object.entries(ORDENS).map(([valor, rotulo]) => (
                      <DropdownMenuRadioItem key={valor} value={valor}>
                        {rotulo}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant="outline"
                size="sm"
                aria-label="Exportar lista"
                disabled={!filtered.length || loadError}
                onClick={() => setExportarOpen(true)}
              >
                <Download className="h-4 w-4" aria-hidden />
                <span className="max-sm:hidden">Exportar</span>
              </Button>
            </div>
          }
        >
          <MultiSelectFilter
            label="Categorias"
            options={[{ value: SEM_CATEGORIA, label: "Sem categoria" }, ...opcoesCategoria]}
            selected={categoriasFiltro}
            onChange={(cats) => mudarFiltros({ cat: cats.join("|") })}
          />
          {atalhos.map((categoria) => {
            const ativo = categoriasFiltro.includes(categoria);
            return (
              <Button
                key={categoria}
                variant="outline"
                aria-pressed={ativo}
                className={filterTriggerClass(ativo)}
                onClick={() => alternarCategoria(categoria)}
              >
                <span className="truncate">{categoria}</span>
                {ativo && <X className="h-3 w-3" aria-hidden />}
              </Button>
            );
          })}
        </FilterBar>
      }
    >
      {canEdit && cotacoesSoltas > 0 && (
        <div className="mb-3 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-warning-soft px-4 py-2 text-sm text-warning-strong">
          <Link2 className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {cotacoesSoltas === 1
              ? "1 cotação está com o nome do fornecedor solto, fora do cadastro."
              : `${cotacoesSoltas} cotações estão com o nome do fornecedor solto, fora do cadastro.`}
          </span>
          <Button variant="outline" size="sm" onClick={() => setReconciliarOpen(true)}>
            Reconciliar
          </Button>
        </div>
      )}
      <Card className="rounded-2xl border border-black/5 bg-white w-full flex flex-col flex-1 min-h-0 overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardContent className="flex-1 min-h-0 flex flex-col p-0 pb-2">
          {/* O main está com overflow-y-hidden (página de altura fixa), então o
              scroll precisa viver aqui, senão a tabela é cortada sem rolar. */}
          <div className="overflow-x-auto overflow-y-auto w-full flex-1 min-h-0">
            <DataTable
              columns={columns}
              // A lista abre ordenada pelas compras: sem elas, as linhas trocariam de lugar logo depois.
              data={{ rows: ordenados, isPending: !carregou || somandoCompras, error: null }}
              sortingState={[{ id: colunaOrdem, desc: direcao === "desc" }]}
              onSortingChange={([nova]) => nova && mudarFiltros({ ordem: `${nova.id}.${nova.desc ? "desc" : "asc"}` })}
              rowKey={(f) => f.id}
              rowLabel={(f) => `Ver ${f.nome}`}
              onRowClick={setVendo}
              emptyState={emptyState}
            />
          </div>
        </CardContent>
      </Card>
      {fornecedores.length > 0 && (
        <p className="shrink-0 pt-2 text-xs text-muted-foreground">
          A entrega vem dos pedidos confirmados nas obras. A nota é a média das avaliações da equipe.
        </p>
      )}

      {vendo && (
        <PainelFornecedor
          fornecedor={vendo}
          ano={ano}
          compras={compras?.get(vendo.id)}
          entregas={entregas.get(vendo.id)}
          onFechar={() => setVendo(null)}
          onEditar={
            canEdit
              ? () => {
                  setVendo(null);
                  abrirFormulario(vendo);
                }
              : undefined
          }
          onAbrirFicha={() => {
            setVendo(null);
            abrirCard(`/gestao/fornecedores/${vendo.id}`, vendo.id, vendo.nome);
          }}
        />
      )}

      <FornecedorFormDialog
        key={formulario.vez}
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        fornecedor={formulario.fornecedor}
        categoriasConhecidas={categorias}
        onSalvo={() => {
          void fetchFornecedores();
          void buscarCatalogo();
        }}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        onConfirm={handleDeleteConfirm}
        title="Excluir fornecedor"
        itemName={toDelete?.nome}
        description="O fornecedor sai das listagens e o histórico de despesas é preservado."
        confirmText="Excluir"
        cancelText="Cancelar"
      />

      {exportarOpen && (
        <ExportarFornecedoresDialog
          fechar={() => setExportarOpen(false)}
          fornecedores={filtered}
          categorias={categoriasFiltro.map((c) => (c === SEM_CATEGORIA ? "Sem categoria" : c))}
          desabilitado={loadError}
        />
      )}
      <ReconciliarDialog open={reconciliarOpen} onOpenChange={setReconciliarOpen} />
      {importando && (
        <ImportarContatosDialog
          tipo="fornecedores"
          onClose={() => setImportando(false)}
          onImportado={() => void fetchFornecedores()}
        />
      )}
    </PilarPage>
  );
}
