import { useEffect, useMemo, useState } from "react";
import { Plus, FileText, LayoutTemplate, ArrowUpDown, MoreHorizontal, Search } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { FilterBar, FilterClear, FilterPopover, FilterSelect } from "@/components/filters/FilterBar";
import { useAbrirCard, useAcomodar, useAdiantarDetalhe } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PilarPage } from "@/components/PilarPage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import { useIsMobile } from "@/hooks/use-mobile";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { usePropostas } from "@/hooks/usePropostas";
import { useRegistrarPagina } from "@/hooks/useRecentes";
import { CONTAINER_TELA_DADOS } from "@/lib/shellLayout";
import { fetchClientesLookup } from "@/lib/supabaseQueries";
import { useQuery } from "@tanstack/react-query";
import { TabelaPropostas } from "./components/TabelaPropostas";
import { TemplatesManager } from "./components/TemplatesManager";
import { useExcluirProposta } from "./hooks/useExcluirProposta";
import { useRetornosDasPropostas } from "./hooks/useRetornos";
import { useVersoesVistas } from "./hooks/useVersoesVistas";
import {
  emAberto,
  noSegmento,
  ordenarPropostas,
  statusDaProposta,
  type Ordem,
  type Segmento,
} from "./lib/listaPropostas";

const SEGMENTOS: ViewOption<Segmento>[] = [
  { value: "abertas", label: "Abertas" },
  { value: "aceitas", label: "Aceitas" },
  { value: "recusadas", label: "Recusadas" },
  { value: "todas", label: "Todas" },
];

const ORDENS: Record<Ordem, string> = {
  passo: "próximo passo",
  valor: "maior valor",
  criacao: "mais recentes",
  validade: "validade",
  titulo: "nome",
};

type Filtros = {
  q: string;
  situacao: Segmento;
  ordem: Ordem;
  cliente: string;
  tipo: "all" | "proposta" | "contrato";
  data: "created_at" | "validade";
  de: string;
  ate: string;
};

const FILTROS_PADRAO: Filtros = {
  q: "",
  situacao: "abertas",
  ordem: "passo",
  cliente: "all",
  tipo: "all",
  data: "created_at",
  de: "",
  ate: "",
};
const FILTROS_VALIDOS = {
  situacao: SEGMENTOS.map((s) => s.value),
  ordem: Object.keys(ORDENS),
  tipo: ["all", "proposta", "contrato"],
  data: ["created_at", "validade"],
};

const carregarDetalhe = () => import("./PropostaPagina");

export default function Propostas() {
  const formatCurrency = useMoneyMask();
  const isMobile = useIsMobile();
  usePageTitle("Propostas");
  useRegistrarPagina("pagina", "/documentos", "Documentos");
  const { data: propostas = [], isLoading, isError: propostasErro, refetch: refetchPropostas } = usePropostas();
  const navigate = useNavigate();
  const abrirCard = useAbrirCard();
  useAdiantarDetalhe(carregarDetalhe);
  useAcomodar(!isLoading);
  const [searchParams] = useSearchParams();

  const { can } = usePermissions();
  const canDelete = can("propostas", "delete");
  const excluir = useExcluirProposta();
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; titulo: string } | null>(null);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [filtros, mudarFiltros] = useFiltrosNaUrl(FILTROS_PADRAO, { validos: FILTROS_VALIDOS });
  const clearFilters = () => mudarFiltros({ ...FILTROS_PADRAO, situacao: filtros.situacao, ordem: filtros.ordem });
  const { q: searchTerm, situacao: segmento, ordem, cliente: filterCliente, tipo: filterTipo } = filtros;
  const { data: filterDateField, de: filterDateFrom, ate: filterDateTo } = filtros;

  const { data: clientes = [] } = useQuery({ queryKey: ["clientes-select"], queryFn: fetchClientesLookup });

  // Links antigos ?edit=<id> (ex.: "Criar proposta" no lead) caem na página da proposta.
  useEffect(() => {
    const editId = searchParams.get("edit");
    if (editId) navigate(`/gestao/propostas/${editId}?passo=2`, { replace: true });
  }, [searchParams, navigate]);

  const hoje = new Date().toISOString().slice(0, 10);

  const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // Filtros do popover (o segmento e a busca têm controle próprio).
  const activeAdvancedFilters =
    (filterCliente !== "all" ? 1 : 0) + (filterTipo !== "all" ? 1 : 0) + (filterDateFrom || filterDateTo ? 1 : 0);

  const { data: retornos } = useRetornosDasPropostas();
  const filteredPropostas = useMemo(() => {
    const term = normalize(searchTerm.trim());
    const list = propostas.filter((p) => {
      if (term) {
        const haystack = normalize(`${p.titulo} ${p.codigo || ""} ${p.cliente_nome || ""} ${p.lead_nome || ""}`);
        if (!haystack.includes(term)) return false;
      }
      if (!noSegmento(statusDaProposta(p, hoje), segmento)) return false;
      if (filterCliente !== "all" && p.cliente_id !== filterCliente) return false;
      if (filterTipo !== "all") {
        const isContrato = !!(p.contrato_enviado || p.contrato_assinado || p.contrato_recusado);
        if (filterTipo === "contrato" && !isContrato) return false;
        if (filterTipo === "proposta" && isContrato) return false;
      }
      if (filterDateFrom || filterDateTo) {
        const raw = filterDateField === "validade" ? p.validade : p.created_at;
        const d = raw ? raw.slice(0, 10) : "";
        if (!d) return false;
        if (filterDateFrom && d < filterDateFrom) return false;
        if (filterDateTo && d > filterDateTo) return false;
      }
      return true;
    });
    return ordenarPropostas(list, ordem, hoje, retornos);
  }, [
    propostas,
    retornos,
    searchTerm,
    segmento,
    filterCliente,
    filterTipo,
    filterDateField,
    filterDateFrom,
    filterDateTo,
    ordem,
    hoje,
  ]);

  const { data: versoes = [] } = useVersoesVistas();
  const abertas = propostas.filter((p) => emAberto(statusDaProposta(p, hoje)));
  const somaAbertas = abertas.reduce((total, p) => total + (p.valor_proposto ?? 0), 0);

  const limparTudo = () => {
    clearFilters();
    mudarFiltros({ situacao: "todas" });
  };

  // Toolbar padrão (SPEC 124). Busca de texto fica no header.
  const toolbar = (
    <FilterBar
      end={
        <>
          {!isLoading && (
            <span className="text-xs text-muted-foreground tabular-nums max-sm:hidden">
              {abertas.length} {abertas.length === 1 ? "aberta" : "abertas"} ·{" "}
              <b className="font-semibold text-foreground">{formatCurrency(somaAbertas)}</b>
            </span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label={`Ordenar: ${ORDENS[ordem]}`}>
                <ArrowUpDown className="h-4 w-4 sm:mr-1.5" />
                <span className="max-sm:hidden">Ordenar: {ORDENS[ordem]}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup value={ordem} onValueChange={(v) => mudarFiltros({ ordem: v as Ordem })}>
                {Object.entries(ORDENS).map(([valor, rotulo]) => (
                  <DropdownMenuRadioItem key={valor} value={valor}>
                    {rotulo}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      }
    >
      {/* Quatro abas não cabem ao lado dos filtros no celular. */}
      {isMobile ? (
        <FilterSelect
          label="Situação"
          value={segmento}
          emptyValue="todas"
          onChange={(v) => mudarFiltros({ situacao: v as Segmento })}
          options={SEGMENTOS}
        />
      ) : (
        <ViewSwitcher
          options={SEGMENTOS}
          value={segmento}
          onChange={(situacao) => mudarFiltros({ situacao })}
          ariaLabel="Situação"
        />
      )}
      <FilterPopover resultados={filteredPropostas.length} count={activeAdvancedFilters} onClear={clearFilters}>
        <div className="space-y-4 p-4">
          <div className="space-y-1.5">
            <Label>Cliente</Label>
            <Select value={filterCliente} onValueChange={(cliente) => mudarFiltros({ cliente })}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder="Todos os clientes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os clientes</SelectItem>
                {clientes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select value={filterTipo} onValueChange={(v) => mudarFiltros({ tipo: v as typeof filterTipo })}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="proposta">Só propostas</SelectItem>
                <SelectItem value="contrato">Com contrato</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>Período</Label>
              <Select
                value={filterDateField}
                onValueChange={(v) => mudarFiltros({ data: v as typeof filterDateField })}
              >
                <SelectTrigger className="h-7 w-32 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="created_at">Criação</SelectItem>
                  <SelectItem value="validade">Validade</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <DatePicker value={filterDateFrom} onChange={(de) => mudarFiltros({ de })} placeholder="De" />
              <DatePicker value={filterDateTo} onChange={(ate) => mudarFiltros({ ate })} placeholder="Até" />
            </div>
          </div>
        </div>
      </FilterPopover>
      <FilterClear count={activeAdvancedFilters} onClick={clearFilters} />
    </FilterBar>
  );

  const pagina = {
    title: "Propostas",
    search: {
      value: searchTerm,
      onChange: (q: string) => mudarFiltros({ q }),
      placeholder: "Buscar por título ou cliente",
    },
    primaryAction: {
      label: "Nova proposta",
      icon: Plus,
      feature: "propostas" as const,
      dataTour: "onb-nova-proposta",
      onClick: () => navigate("/gestao/propostas/nova"),
    },
    actions: (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="outline" aria-label="Mais ações">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setIsTemplatesOpen(true)}>
            <LayoutTemplate className="mr-2 h-4 w-4" /> Modelos de contrato
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    toolbar,
    density: "compact" as const,
  };

  if (isLoading) {
    return (
      <PilarPage {...pagina}>
        <Esqueleto forma="tabela" linhas={8} label="Carregando as propostas" />
      </PilarPage>
    );
  }

  // S5: o erro de carga da lista vivia só no hook (`usePropostas` joga o
  // erro para cima) e a página lia só `isLoading` — a falha caía no vazio
  // "Nenhuma proposta cadastrada". Agora há estado de erro com retry, no
  // mesmo padrão de Início/Obras/Projetos. Nunca tela branca parada.
  if (propostasErro) {
    return (
      <PilarPage {...pagina}>
        <div className="rounded-3xl border border-danger-soft-border bg-danger-soft px-4 py-3 text-sm text-danger-strong">
          Não foi possível carregar as propostas.{" "}
          <button type="button" onClick={() => void refetchPropostas()} className="underline">
            Tentar de novo
          </button>
        </div>
      </PilarPage>
    );
  }

  return (
    // Tabela preenche a altura que sobra e rola por dentro no desktop (auditoria de espaço, 2026-11).
    <PilarPage {...pagina} containerClassName={CONTAINER_TELA_DADOS}>
      <Card className="rounded-2xl border border-black/5 bg-white w-full flex flex-col min-h-0 max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardContent className="flex min-h-0 flex-1 flex-col p-0 pb-4">
          {propostas.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Nenhuma proposta cadastrada"
              description="Crie sua primeira proposta para começar."
            />
          ) : filteredPropostas.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Nenhuma proposta encontrada"
              description="Ajuste os filtros para ver mais resultados."
              action={{
                label: "Limpar filtros",
                variant: "outline",
                onClick: limparTudo,
              }}
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-x-auto">
              <TabelaPropostas
                propostas={filteredPropostas}
                versoes={versoes}
                hoje={hoje}
                retornos={retornos}
                onAbrir={(p) => abrirCard(`/gestao/propostas/${p.id}`, p.id, p.titulo)}
                onExcluir={canDelete ? (p) => setConfirmDelete({ id: p.id, titulo: p.titulo }) : undefined}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sheet de Templates */}
      <Sheet open={isTemplatesOpen} onOpenChange={setIsTemplatesOpen}>
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader className="mb-4">
            <SheetTitle>Modelos de contrato</SheetTitle>
          </SheetHeader>
          <TemplatesManager />
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
        title="Excluir proposta"
        itemName={confirmDelete?.titulo}
        description="A proposta sai da lista. Você poderá restaurá-la logo em seguida pelo aviso de desfazer."
        confirmText="Excluir"
        onConfirm={() => {
          if (confirmDelete && canDelete) excluir(confirmDelete.id, confirmDelete.titulo, () => setConfirmDelete(null));
        }}
      />
    </PilarPage>
  );
}
