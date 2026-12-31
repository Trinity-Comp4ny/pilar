import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import { usePendenciasObras } from "@/hooks/usePendenciasObras";
import { useMemo, useState } from "react";
import { Calculator, GitBranch, HardHat, LayoutGrid, List, MapPin, Plus, User } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useAcomodar, useAdiantarDetalhe } from "@/components/motion/cardVoador";
import { PilarPage } from "@/components/PilarPage";
import { KPICard } from "@/components/KPICard";
import { KpiResumo } from "@/components/KpiResumo";
import { CollapsibleKpiSection } from "@/components/CollapsibleKpiSection";
import { EmptyState } from "@/components/EmptyState";
import { FilterBar, FilterClear, FilterSelect } from "@/components/filters/FilterBar";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { useResumoCustoObras } from "@/pages/obras/hooks/useResumoCustoObras";
import { useSituacaoCampo } from "@/pages/obras/hooks/useSituacaoCampo";
import { useObras, useUpdateObra, type ObraResumo } from "@/pages/obras/hooks/useObras";
import { ObraFormDialog } from "./components/ObraFormDialog";
import { ListaObras } from "./components/ListaObras";
import { ObrasQuadro } from "./components/ObrasQuadro";

type Visao = "quadro" | "lista";
const VISOES: ViewOption<Visao>[] = [
  { value: "quadro", label: "Quadro", icon: LayoutGrid },
  { value: "lista", label: "Lista", icon: List },
];

const carregarDetalhe = () => import("@/pages/obras/[id]");

export default function ObrasPage() {
  usePageTitle("Obras");
  const { can } = usePermissions();
  const navigate = useNavigate();
  const canCreate = can("obras", "create");
  // Com a estimativa ligada na empresa, o menu de "Nova obra" oferece os dois caminhos (SPEC 136, BEZ-24).
  const podeEstimar = can("estimativa_obra", "create");
  const [params, setParams] = useSearchParams();
  const visao: Visao = params.get("v") === "lista" ? "lista" : "quadro";
  const mudarVisao = (v: Visao) =>
    setParams(
      (atual) => {
        const p = new URLSearchParams(atual);
        if (v === "lista") p.set("v", v);
        else p.delete("v");
        return p;
      },
      { replace: true }
    );
  const [filtros, mudarFiltros] = useFiltrosNaUrl({ q: "", resp: "todos" });
  const { q: search, resp: responsavel } = filtros;
  const [dialogOpen, setDialogOpen] = useState(false);
  // Coluna em que a obra nova nasce, quando vem do "Adicionar obra" do quadro.
  const [statusInicial, setStatusInicial] = useState<string>();
  const emBranco = () => {
    setStatusInicial(undefined);
    setDialogOpen(true);
  };
  const comEstimativa = () => navigate("/obras/estimativas/nova");
  const { data: obras = [], isLoading, isError } = useObras();
  const { data: custos } = useResumoCustoObras();
  const { data: pendencias } = usePendenciasObras();
  const { data: campo } = useSituacaoCampo();
  const atualizar = useUpdateObra();
  const mudarStatus = (obra: ObraResumo, status: string) =>
    atualizar.mutate(
      { id: obra.id, status },
      { onError: () => toast.error("Não deu para mudar o status da obra.", { description: "Tente de novo." }) }
    );

  const setResponsavel = (resp: string) => mudarFiltros({ resp });
  const responsaveis = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of obras) if (o.responsavel) m.set(o.responsavel.id, o.responsavel.nome);
    return [...m].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([value, label]) => ({ value, label }));
  }, [obras]);

  const filtradas = useMemo(() => {
    const t = search.trim().toLowerCase();
    return obras.filter((o) => {
      if (responsavel !== "todos" && o.responsavel?.id !== responsavel) return false;
      if (!t) return true;
      return o.nome.toLowerCase().includes(t) || (o.projeto?.nome ?? "").toLowerCase().includes(t);
    });
  }, [obras, search, responsavel]);

  const temObras = !isLoading && !isError && filtradas.length > 0;
  const quadro = temObras && visao === "quadro";
  useAdiantarDetalhe(carregarDetalhe);
  useAcomodar(temObras);
  const ativas = obras.filter((o) => o.status === "em_andamento").length;
  const paralisadas = obras.filter((o) => o.status === "paralisada").length;

  return (
    <PilarPage
      title="Obras"
      search={{ value: search, onChange: (q) => mudarFiltros({ q }), placeholder: "Buscar obra ou projeto" }}
      primaryAction={{
        label: "Nova obra",
        onClick: emBranco,
        opcoes: podeEstimar
          ? [
              {
                label: "Começar com estimativa",
                descricao: "Descreva a obra e receba custo e cronograma para ajustar.",
                icon: Calculator,
                onClick: comEstimativa,
              },
              {
                label: "Começar em branco",
                descricao: "Crie a obra e monte o cronograma você mesmo.",
                icon: Plus,
                onClick: emBranco,
              },
            ]
          : undefined,
        icon: Plus,
        feature: "obras",
        dataTour: "onb-nova-obra",
      }}
      acoes={[
        ...(can("mapa", "view")
          ? [{ label: "Mapa", icon: MapPin, onClick: () => navigate("/projetos/mapa?ver=obras") }]
          : []),
        ...(canCreate ? [{ label: "Fluxos", icon: GitBranch, onClick: () => navigate("/obras/fluxos") }] : []),
      ]}
      toolbar={
        <FilterBar>
          <ViewSwitcher options={VISOES} value={visao} onChange={mudarVisao} iconOnlyOnMobile />
          <FilterSelect
            label="Responsável"
            icon={User}
            value={responsavel}
            emptyValue="todos"
            onChange={setResponsavel}
            options={[{ value: "todos", label: "Todos" }, ...responsaveis]}
          />
          <FilterClear count={responsavel !== "todos" ? 1 : 0} onClick={() => setResponsavel("todos")} />
        </FilterBar>
      }
      density="compact"
      className={quadro ? "md:overflow-y-hidden" : undefined}
      containerClassName={cn("flex flex-col", quadro && "md:h-full md:min-h-0")}
    >
      <CollapsibleKpiSection
        storageKey="obras"
        comecaRecolhida
        resumo={
          isLoading ? undefined : (
            <KpiResumo
              itens={[
                { texto: `${obras.length} ${obras.length === 1 ? "obra" : "obras"}` },
                { texto: `${ativas} em andamento` },
                {
                  texto: `${paralisadas} ${paralisadas === 1 ? "paralisada" : "paralisadas"}`,
                  alerta: paralisadas > 0,
                },
              ]}
            />
          )
        }
      >
        <div className="grid grid-cols-3 gap-2">
          <KPICard density="compact" label="Obras" value={String(obras.length)} icon={HardHat} loading={isLoading} />
          <KPICard density="compact" label="Em andamento" value={String(ativas)} tone="info" loading={isLoading} />
          <KPICard
            density="compact"
            label="Paralisadas"
            value={String(paralisadas)}
            tone="attention"
            loading={isLoading}
          />
        </div>
      </CollapsibleKpiSection>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <EmptyState
          icon={HardHat}
          title="Não foi possível carregar as obras"
          description="Recarregue a página. Se persistir, avise o suporte."
        />
      ) : obras.length === 0 ? (
        <EmptyState
          icon={HardHat}
          title="Nenhuma obra ainda"
          description="Crie a primeira obra a partir de um projeto para acompanhar a execução em campo."
          action={canCreate ? { label: "Nova obra", onClick: emBranco } : undefined}
        >
          {canCreate && podeEstimar && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={comEstimativa}>
              Começar com estimativa
            </Button>
          )}
        </EmptyState>
      ) : filtradas.length === 0 ? (
        <EmptyState icon={HardHat} title="Nada encontrado" description="Nenhuma obra bate com a busca." />
      ) : visao === "lista" ? (
        <ListaObras
          obras={filtradas}
          podeEditar={can("obras", "edit")}
          onMudarStatus={mudarStatus}
          custos={custos}
          pendencias={pendencias?.porObra}
          campo={campo}
        />
      ) : (
        <div className="min-h-0 flex-1">
          <ObrasQuadro
            obras={filtradas}
            todas={obras}
            onNova={(status) => {
              setStatusInicial(status);
              setDialogOpen(true);
            }}
            podeEditar={can("obras", "edit")}
            onMudarStatus={mudarStatus}
            custos={custos}
            pendencias={pendencias?.porObra}
          />
        </div>
      )}

      <ObraFormDialog open={dialogOpen} onOpenChange={setDialogOpen} statusInicial={statusInicial} />
    </PilarPage>
  );
}
