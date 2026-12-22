import { ImportarContatosDialog } from "@/components/ImportarContatosDialog";
import { PontoStatus } from "@/components/StatusBadge";
import { RowActions } from "@/components/data/RowActions";
import { useState, useEffect } from "react";
import { useAbrirCard, useAcomodar, useAdiantarDetalhe } from "@/components/motion/cardVoador";
import { useSearchParams } from "react-router-dom";
import type { SortingState } from "@tanstack/react-table";
import { monitoring } from "@/lib/monitoring";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDaFunction } from "@/lib/edgeError";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FilterBar, FilterClear } from "@/components/filters/FilterBar";
import { FiltrosClientes } from "./FiltrosClientes";
import { useResumoClientes, resumoOuVazio } from "./hooks/useResumoClientes";
import { formatCurrency } from "@/lib/format";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Mail,
  Trash2,
  Pencil,
  UsersRound,
  AlertCircle,
  FileSpreadsheet,
} from "lucide-react";
import { toast } from "sonner";
import { PilarPage } from "@/components/PilarPage";
import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import { usePermissions } from "@/hooks/usePermissions";
import { useAbrirCriacaoPelaUrl } from "@/hooks/useAbrirCriacaoPelaUrl";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { usePageTitle } from "@/hooks/usePageTitle";
import {
  useClientes,
  useClientesPaginados,
  useOrigensClientes,
  type Cliente,
  type ClienteSortField,
  type FiltroTriplo,
} from "@/hooks/useClientes";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { ClienteMessageDialog } from "./ClienteMessageDialog";
import { ClienteFormDialog } from "./ClienteFormDialog";
import { EmptyState } from "@/components/EmptyState";
import { CLIENTES_PAGE_SIZE, getTotalPages, clampPage, getPageRange } from "./pagination";
import { CONTAINER_TELA_DADOS } from "@/lib/shellLayout";

const carregarDetalhe = () => import("@/pages/clientes/[id]");

type Filtros = {
  q: string;
  origem: string;
  tipo: string;
  projeto: FiltroTriplo;
  portal: FiltroTriplo;
  ordem: ClienteSortField | "";
  sentido: "asc" | "desc";
  pag: string;
};
const FILTROS_PADRAO: Filtros = {
  q: "",
  origem: "all",
  tipo: "all",
  projeto: "all",
  portal: "all",
  ordem: "",
  sentido: "asc",
  pag: "1",
};
const FILTROS_VALIDOS = {
  projeto: ["all", "com", "sem"],
  portal: ["all", "com", "sem"],
  ordem: ["nome", "cpf_cnpj", "created_at"],
  sentido: ["asc", "desc"],
};
export default function Clientes() {
  usePageTitle("Clientes");
  const abrirCard = useAbrirCard();
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = usePermissions();
  const canShowActions = can("clientes", "edit");
  const [importando, setImportando] = useState(false);

  // Mutations e ações de portal. enableListQueries: false porque a lista agora
  // vem paginada do servidor; este hook aqui é só para deleteCliente e o status
  // do portal (query própria, sempre ligada, independente de enableListQueries).
  const { deleteCliente, portalStatusPorCliente } = useClientes({ enableListQueries: false, enablePortalStatus: true });

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCliente, setEditingCliente] = useState<Cliente | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [clienteToDelete, setClienteToDelete] = useState<{ id: string; nome: string } | null>(null);

  const [filtros, mudarFiltros] = useFiltrosNaUrl(FILTROS_PADRAO, { validos: FILTROS_VALIDOS });
  const {
    q: searchTerm,
    origem: filterOrigem,
    portal: filterPortal,
    tipo: filterTipo,
    projeto: filterProjeto,
  } = filtros;
  const sortField = (filtros.ordem || null) as ClienteSortField | null;
  const sortDirection = filtros.sentido;
  const [debouncedSearch, setDebouncedSearch] = useState(searchTerm.trim());

  const page = Math.max(0, (Number.parseInt(filtros.pag, 10) || 1) - 1);
  const setPage = (p: number) => mudarFiltros({ pag: String(p + 1) });
  // Qualquer mudança de filtro ou ordem volta para a primeira página.
  const filtrar = (parte: Partial<Filtros>) => mudarFiltros({ ...parte, pag: "1" });

  // Message modal
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false);
  const [selectedClienteForMessage, setSelectedClienteForMessage] = useState<Cliente | null>(null);
  const [messageText, setMessageText] = useState("");
  const [subjectText, setSubjectText] = useState("");

  // Debounce da busca para não disparar uma consulta por tecla.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const { clientes, total, isLoading, isFetching, isError, error, refetch } = useClientesPaginados({
    page,
    pageSize: CLIENTES_PAGE_SIZE,
    search: debouncedSearch,
    origem: filterOrigem,
    tipoPessoa: filterTipo,
    portal: filterPortal,
    projeto: filterProjeto,
    sortField: sortField ?? "nome",
    sortDir: sortField ? sortDirection : "asc",
  });

  const { data: origens = [] } = useOrigensClientes();
  const { data: resumos } = useResumoClientes(clientes.map((c) => c.id));

  const totalPages = getTotalPages(total, CLIENTES_PAGE_SIZE);
  const range = getPageRange(page, CLIENTES_PAGE_SIZE, total);

  const hasActiveFilters =
    debouncedSearch !== "" ||
    filterOrigem !== "all" ||
    filterPortal !== "all" ||
    filterTipo !== "all" ||
    filterProjeto !== "all";

  // Corrige a página se ela ficar fora do intervalo (ex.: excluir o último item
  // da última página). Só age quando não há carregamento em voo.
  useEffect(() => {
    if (isFetching || total === 0) return;
    const clamped = clampPage(page, totalPages);
    if (clamped !== page) mudarFiltros({ pag: String(clamped + 1) });
  }, [page, total, totalPages, isFetching, mudarFiltros]);

  const handleOpenCreate = () => {
    setEditingCliente(null);
    setIsDialogOpen(true);
  };

  // "Novo cliente" da busca rápida (⌘K) chega com ?new=1. Mesmo gate do botão.
  useAbrirCriacaoPelaUrl(can("clientes", "create"), handleOpenCreate);

  const handleEditClick = (cliente: Cliente, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingCliente(cliente);
    setIsDialogOpen(true);
  };

  // Deep-link ?edit=<id>: abre o formulário mesmo que o cliente não esteja na
  // página atual (busca o registro pontual quando necessário).
  useEffect(() => {
    const editId = searchParams.get("edit");
    if (!editId) return;

    const local = clientes.find((c) => c.id === editId);
    if (local) {
      setEditingCliente(local);
      setIsDialogOpen(true);
      setSearchParams({}, { replace: true });
      return;
    }

    let active = true;
    supabase
      .from("clientes")
      .select("*")
      .eq("id", editId)
      .is("deleted_at", null)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return;
        setEditingCliente(data as unknown as Cliente);
        setIsDialogOpen(true);
        setSearchParams({}, { replace: true });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, clientes]);

  const handleSendMessage = async () => {
    if (!selectedClienteForMessage || !messageText.trim() || !subjectText.trim()) return;
    const nomeCompleto = `${selectedClienteForMessage.nome}${selectedClienteForMessage.sobrenome ? " " + selectedClienteForMessage.sobrenome : ""}`;
    try {
      const { error } = await supabase.functions.invoke("send-manual-client-email", {
        body: {
          cliente_id: selectedClienteForMessage.id,
          subject: subjectText,
          message: messageText,
        },
      });

      if (error) {
        // Mantém o diálogo aberto com assunto e texto: o usuário tenta de novo sem redigitar.
        toast.error(`Não foi possível enviar a mensagem para ${nomeCompleto}`, {
          description: await mensagemDaFunction(error, "Tente novamente em instantes."),
        });
        monitoring.captureException(error, { context: "sendClientMessage" });
        return;
      }

      resetMessageModal();
      toast.success(`Mensagem enviada com sucesso para o cliente ${nomeCompleto}.`);
    } catch (error) {
      monitoring.captureException(error, { context: "sendClientMessage unexpected" });
      toast.error("Não foi possível enviar a mensagem", { description: "Tente novamente em instantes." });
    }
  };

  const resetMessageModal = () => {
    setIsMessageModalOpen(false);
    setMessageText("");
    setSubjectText("");
    setSelectedClienteForMessage(null);
  };

  const handleDeleteClick = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const cliente = clientes.find((c) => c.id === id);
    const nomeCompleto = cliente ? `${cliente.nome}${cliente.sobrenome ? " " + cliente.sobrenome : ""}` : "Cliente";
    setClienteToDelete({ id, nome: nomeCompleto });
    setConfirmDeleteOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!clienteToDelete) return;
    try {
      await deleteCliente(clienteToDelete.id);
    } catch (err) {
      monitoring.captureException(err, { context: "handleDeleteCliente" });
    }
    setConfirmDeleteOpen(false);
    setClienteToDelete(null);
  };

  // Ordenação é server-side (a página em memória não pode ser reordenada
  // localmente), então a tabela recebe estado + callback controlados em vez
  // de deixar o DataTable ordenar sozinho.
  const sortingState: SortingState = sortField ? [{ id: sortField, desc: sortDirection === "desc" }] : [];

  const handleSortingChange = (next: SortingState) => {
    const [first] = next;
    if (!first) {
      filtrar({ ordem: "", sentido: "asc" });
      return;
    }
    filtrar({ ordem: first.id as ClienteSortField, sentido: first.desc ? "desc" : "asc" });
  };

  useAdiantarDetalhe(carregarDetalhe);
  useAcomodar(!isLoading);

  const handleRowClick = (cliente: Cliente) => {
    abrirCard(
      `/gestao/clientes/${cliente.id}`,
      cliente.id,
      [cliente.nome, cliente.sobrenome].filter(Boolean).join(" ")
    );
  };

  const semFiltro = { origem: "all", portal: "all", tipo: "all", projeto: "all" } as const;
  const clearFilters = () => filtrar({ q: "", ...semFiltro });

  const acoesColumn: ColumnDef<Cliente> = {
    key: "acoes",
    header: <span className="sr-only">Ações</span>,
    align: "end",
    cell: (cliente) => (
      <RowActions
        label={cliente.nome}
        actions={[
          {
            label: cliente.email ? "Enviar mensagem" : "Enviar mensagem (sem e-mail)",
            icon: Mail,
            disabled: !cliente.email,
            onClick: () => {
              setSelectedClienteForMessage(cliente);
              setIsMessageModalOpen(true);
            },
          },
          { label: "Editar", icon: Pencil, hidden: !can("clientes", "edit"), onClick: () => handleEditClick(cliente) },
          {
            label: "Excluir",
            icon: Trash2,
            destructive: true,
            hidden: !can("clientes", "delete"),
            onClick: () => handleDeleteClick(cliente.id),
          },
        ]}
      />
    ),
  };

  const columns: ColumnDef<Cliente>[] = [
    {
      key: "nome",
      mobile: "title",
      header: "Cliente",
      getSortValue: (cliente) => cliente.nome,
      cell: (cliente) => (
        <div className="min-w-0">
          <p className="truncate font-medium">
            <span data-voa={cliente.id}>
              {cliente.nome}
              {cliente.sobrenome ? ` ${cliente.sobrenome}` : ""}
            </span>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {[
              cliente.tipo_pessoa === "PJ" ? "Empresa" : cliente.tipo_pessoa === "PF" ? "Pessoa física" : null,
              cliente.origem,
            ]
              .filter(Boolean)
              .join(" · ") || "Sem origem informada"}
          </p>
        </div>
      ),
    },
    {
      key: "relacao",
      mobile: "subtitle",
      header: "Projetos e obras",
      className: "hidden md:table-cell text-sm",
      cell: (cliente) => {
        const r = resumoOuVazio(resumos, cliente.id);
        const partes = [
          r.projetos > 0 ? `${r.projetos} ${r.projetos === 1 ? "projeto" : "projetos"}` : null,
          r.obras > 0 ? `${r.obras} ${r.obras === 1 ? "obra" : "obras"}` : null,
        ].filter(Boolean);
        return partes.length > 0 ? partes.join(" · ") : <span className="text-muted-foreground">Sem projeto</span>;
      },
    },
    {
      key: "em_aberto",
      header: "Em aberto",
      align: "end",
      className: "hidden md:table-cell text-sm tabular-nums",
      cell: (cliente) => {
        const { emAberto } = resumoOuVazio(resumos, cliente.id);
        return emAberto > 0 ? formatCurrency(emAberto) : <span className="text-muted-foreground">-</span>;
      },
    },
    {
      key: "ultima_interacao",
      header: "Última interação",
      className: "hidden md:table-cell text-sm",
      cell: (cliente) => {
        const ultima = resumoOuVazio(resumos, cliente.id).ultimaInteracao;
        if (!ultima) return <span className="text-muted-foreground">Sem registro</span>;
        const quando = formatDistanceToNow(new Date(ultima.em), { addSuffix: true, locale: ptBR });
        return (
          <span>
            {quando}
            <span className="text-muted-foreground"> · {ultima.texto}</span>
          </span>
        );
      },
    },
    {
      key: "portal",
      mobile: "badge",
      header: "Portal",
      className: "hidden md:table-cell",
      cell: (cliente) => {
        const status = portalStatusPorCliente.get(cliente.id);
        if (status === "ativo") return <PontoStatus tom="positive">Ativo</PontoStatus>;
        if (status === "convite_pendente") return <PontoStatus tom="warning">Convite pendente</PontoStatus>;
        return <PontoStatus tom="neutral">Sem portal</PontoStatus>;
      },
    },
    ...(canShowActions ? [acoesColumn] : []),
  ];

  const filtrosAtivos =
    (filterTipo !== "all" ? 1 : 0) +
    (filterOrigem !== "all" ? 1 : 0) +
    (filterProjeto !== "all" ? 1 : 0) +
    (filterPortal !== "all" ? 1 : 0);
  const limparFiltros = () => filtrar(semFiltro);

  // Um botão Filtros; só o que está ativo aparece como "Limpar".
  const toolbar = (
    <FilterBar
      end={
        <span className="text-xs text-muted-foreground tabular-nums">
          {total > 0 ? `${range.from}-${range.to} de ${total}` : isLoading ? null : "Nenhum cliente"}
        </span>
      }
    >
      <FiltrosClientes
        resultados={isFetching ? undefined : total}
        valor={{ tipo: filterTipo, origem: filterOrigem, projeto: filterProjeto, portal: filterPortal }}
        origens={origens}
        onChange={filtrar}
      />
      <FilterClear count={filtrosAtivos} onClick={limparFiltros} />
    </FilterBar>
  );

  return (
    <PilarPage
      toolbar={toolbar}
      className="md:overflow-y-hidden"
      containerClassName={CONTAINER_TELA_DADOS}
      density="compact"
      title="Clientes"
      acoes={
        can("clientes", "create")
          ? [{ label: "Importar planilha", icon: FileSpreadsheet, onClick: () => setImportando(true) }]
          : undefined
      }
      search={{ value: searchTerm, onChange: (q) => filtrar({ q }), placeholder: "Buscar por nome, CPF/CNPJ ou email" }}
      primaryAction={{
        label: "Novo cliente",
        onClick: handleOpenCreate,
        icon: Plus,
        feature: "clientes",
        dataTour: "onb-novo-cliente",
      }}
    >
      <Card className="rounded-2xl border border-black/5 bg-white w-full flex flex-col flex-1 min-h-0 overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardContent className="flex-1 min-h-0 flex flex-col p-0 pb-2">
          <div className="overflow-x-auto overflow-y-auto w-full flex-1 min-h-0">
            <DataTable
              columns={columns}
              data={{
                rows: clientes,
                isPending: isLoading,
                error: isError ? (error ?? new Error("Erro desconhecido")) : null,
              }}
              rowKey={(cliente) => cliente.id}
              onRowClick={handleRowClick}
              sortingState={sortingState}
              onSortingChange={handleSortingChange}
              loadingRows={5}
              errorState={
                <EmptyState
                  icon={AlertCircle}
                  title="Erro ao carregar clientes"
                  description="Não foi possível carregar a lista. Verifique sua conexão e tente novamente."
                  action={{ label: "Tentar novamente", variant: "outline", onClick: () => refetch() }}
                />
              }
              emptyState={
                hasActiveFilters ? (
                  <EmptyState
                    icon={UsersRound}
                    title="Nenhum resultado encontrado"
                    description="Tente ajustar os filtros aplicados."
                    action={{ label: "Limpar filtros", variant: "outline", onClick: clearFilters }}
                  />
                ) : (
                  <EmptyState
                    icon={UsersRound}
                    title="Nenhum cliente cadastrado"
                    description="Crie o primeiro cliente para começar."
                    action={
                      can("clientes", "create") ? { label: "Novo cliente", onClick: handleOpenCreate } : undefined
                    }
                  />
                )
              }
            />
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-4 border-t pt-4 mt-2">
              <p className="text-sm text-muted-foreground">
                Página {page + 1} de {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"

                  onClick={() => setPage(Math.max(page - 1, 0))}
                  disabled={page === 0 || isFetching}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"

                  onClick={() => setPage(Math.min(page + 1, totalPages - 1))}
                  disabled={page >= totalPages - 1 || isFetching}
                >
                  Próxima
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ClienteFormDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} cliente={editingCliente} />

      <ClienteMessageDialog
        open={isMessageModalOpen}
        cliente={selectedClienteForMessage}
        subject={subjectText}
        message={messageText}
        onSubjectChange={setSubjectText}
        onMessageChange={setMessageText}
        onSend={handleSendMessage}
        onOpenChange={(v) => (v ? setIsMessageModalOpen(true) : resetMessageModal())}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        onConfirm={handleDeleteConfirm}
        title="Excluir cliente"
        itemName={clienteToDelete?.nome}
        description="O cliente sai da lista, mas o histórico é preservado. Você pode desfazer logo após excluir."
        confirmText="Excluir"
        cancelText="Cancelar"
      />
      {importando && <ImportarContatosDialog tipo="clientes" onClose={() => setImportando(false)} />}
    </PilarPage>
  );
}
