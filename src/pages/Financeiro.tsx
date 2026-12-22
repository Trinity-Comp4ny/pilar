import { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { startOfMonth, endOfMonth, parseISO, format, isValid } from "date-fns";
import { ArrowLeftRight, LayoutDashboard, Plus, Receipt, Users2, Wallet, FileBarChart } from "lucide-react";
import { PageLayout } from "@/components/PageLayout";
import { PageHeader } from "@/components/PageHeader";
import { FilterBar } from "@/components/filters/FilterBar";
import { PeriodoPopover } from "./financeiro/components/PeriodoPopover";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePermissions } from "@/hooks/usePermissions";
import { useAbrirCriacaoPelaUrl, PARAM_CRIACAO } from "@/hooks/useAbrirCriacaoPelaUrl";
import { useRegistrarPagina } from "@/hooks/useRecentes";
import { SectionTabs, type SectionTab } from "@/components/SectionTabs";
import { FinanceFilterProvider, type Visualizacao } from "./financeiro/contexts/FinanceFilterContext";
import type { NovoLancamentoEscolha } from "./financeiro/components/TipoLancamentoChips";
import { LancamentoFormDialog } from "./financeiro/components/LancamentoFormDialog";
import { TransferenciaFormDialog } from "./financeiro/components/TransferenciaFormDialog";
import type { TipoLancamento } from "./financeiro/hooks/useLancamentosUnified";

const VisaoGeral = lazy(() => import("./financeiro/tabs/VisaoGeral"));
const Carteira = lazy(() => import("./financeiro/tabs/Carteira"));
const Lancamentos = lazy(() => import("./financeiro/tabs/Lancamentos"));
const Conciliacao = lazy(() => import("./financeiro/tabs/Conciliacao"));
const FolhaPagamento = lazy(() => import("./financeiro/tabs/FolhaPagamento"));
const Relatorios = lazy(() => import("./Relatorios"));

const FINANCEIRO_TABS_ALL: SectionTab[] = [
  { id: "visao-geral", label: "Visão Geral", icon: LayoutDashboard },
  { id: "lancamentos", label: "Lançamentos", icon: Receipt, dataTour: "onb-lancamentos" },
  { id: "conciliacao", label: "Conciliação", icon: ArrowLeftRight },
  { id: "folha-pagamento", label: "Folha de Pagamento", icon: Users2 },
  { id: "carteira", label: "Carteira", icon: Wallet },
  { id: "relatorios", label: "Relatórios", icon: FileBarChart },
];

function parseDateParam(v: string | null): Date | undefined {
  if (!v) return undefined;
  const d = parseISO(v);
  return isValid(d) ? d : undefined;
}

export default function Financeiro() {
  useRegistrarPagina("pagina", "/financeiro", "Financeiro");
  const [searchParams, setSearchParams] = useSearchParams();

  const initial = useMemo(() => {
    const now = new Date();
    const tabParam = searchParams.get("tab") || "visao-geral";
    // Links antigos: "importar" virou modal em Lançamentos; "fluxo-caixa" foi fundida na Visão Geral;
    // "faturas" e "contas" foram unificadas na Carteira.
    const legacyTab: Record<string, string> = {
      importar: "lancamentos",
      "fluxo-caixa": "visao-geral",
      faturas: "carteira",
      contas: "carteira",
    };
    return {
      tab: legacyTab[tabParam] ?? tabParam,
      from: parseDateParam(searchParams.get("from")) ?? startOfMonth(now),
      to: parseDateParam(searchParams.get("to")) ?? endOfMonth(now),
      viz: ((searchParams.get("viz") as Visualizacao) || "mes") as Visualizacao,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [activeTab, setActiveTab] = useState<string>(initial.tab);
  const [visualizacao, setVisualizacao] = useState<Visualizacao>(initial.viz);
  const [dateFrom, setDateFrom] = useState<Date | undefined>(initial.from);
  const [dateTo, setDateTo] = useState<Date | undefined>(initial.to);

  const [newTipo, setNewTipo] = useState<TipoLancamento | null>(null);
  const [newTransferencia, setNewTransferencia] = useState(false);

  // O tipo é escolhido dentro do próprio painel (abas): trocar de tipo troca o formulário montado.
  const escolherNovo = (escolha: NovoLancamentoEscolha) => {
    setNewTransferencia(escolha === "transferencia");
    setNewTipo(escolha === "transferencia" ? null : escolha);
  };

  // "Nova receita"/"Nova despesa" da busca rápida (⌘K) chegam com ?new=receita|despesa
  // e abrem o formulário já no tipo; outro valor abre o formulário em Despesa.
  // Fica antes do sync abaixo: os dois gravam a URL no mesmo ciclo e o último vence.
  const { can } = usePermissions();
  useAbrirCriacaoPelaUrl(can("financeiro", "create"), (valor) => {
    if (valor === "receita" || valor === "despesa" || valor === "transferencia") escolherNovo(valor);
    else escolherNovo("despesa");
  });

  // Sync state → URL. Preserva os demais params (ex.: filtros de Lançamentos)
  // em vez de reescrever a query inteira.
  useEffect(() => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        // Consumido por useAbrirCriacaoPelaUrl; não regravar.
        params.delete(PARAM_CRIACAO);
        params.set("tab", activeTab);
        if (dateFrom) params.set("from", format(dateFrom, "yyyy-MM-dd"));
        else params.delete("from");
        if (dateTo) params.set("to", format(dateTo, "yyyy-MM-dd"));
        else params.delete("to");
        if (visualizacao !== "mes") params.set("viz", visualizacao);
        else params.delete("viz");
        return params;
      },
      { replace: true }
    );
  }, [activeTab, dateFrom, dateTo, visualizacao, setSearchParams]);

  const handleTabChange = (v: string) => setActiveTab(v);

  const queryClient = useQueryClient();

  // União das queries que Visão Geral, Lançamentos e Carteira mantêm sobre o
  // mesmo dado: o botão global fica fora de qualquer aba, então precisa
  // invalidar tudo de uma vez, não só o que a aba ativa no momento usa.
  const invalidateFinanceiro = () => {
    queryClient.invalidateQueries({ queryKey: ["lancamentos-pagina"] });
    queryClient.invalidateQueries({ queryKey: ["lancamentos-resumo"] });
    queryClient.invalidateQueries({ queryKey: ["grupos-parcela-resumo"] });
    queryClient.invalidateQueries({ queryKey: ["finance-data"] });
    queryClient.invalidateQueries({ queryKey: ["lancamentos-recentes"] });
    queryClient.invalidateQueries({ queryKey: ["caixa-previsto"] });
    queryClient.invalidateQueries({ queryKey: ["financeiro-pede-acao"] });
  };

  const filterValue = useMemo(
    () => ({ dateFrom, setDateFrom, dateTo, setDateTo, visualizacao, setVisualizacao }),
    [dateFrom, dateTo, visualizacao]
  );

  const isRoot = activeTab === "visao-geral";
  const isMobile = useIsMobile();
  const activeLabel = FINANCEIRO_TABS_ALL.find((t) => t.id === activeTab)?.label ?? "Financeiro";
  usePageTitle(isRoot ? "Financeiro" : `Financeiro · ${activeLabel}`);

  return (
    <FinanceFilterProvider value={filterValue}>
      <PageLayout
        header={
          <PageHeader
            title={isRoot ? "Financeiro" : activeLabel}
            breadcrumbs={isRoot ? undefined : [{ label: "Financeiro", onClick: () => handleTabChange("visao-geral") }]}
            primaryAction={{ label: "Novo lançamento", icon: Plus, onClick: () => escolherNovo("despesa") }}
          />
        }
        // Desktop: o período da Visão geral fica no fim da linha das abas, em vez de ocupar uma
        // linha de 52 px só para ele. No celular as abas já usam a largura toda, então ele
        // continua na barra (auditoria de espaço, 2026-11).
        toolbar={
          isRoot && isMobile ? (
            <FilterBar>
              <PeriodoPopover activeTab={activeTab} />
            </FilterBar>
          ) : undefined
        }
        tabs={
          <div className="flex items-center gap-2">
            <SectionTabs
              tabs={FINANCEIRO_TABS_ALL}
              value={activeTab}
              onValueChange={handleTabChange}
              ariaLabel="Seções do financeiro"
              className="min-w-0 flex-1"
            />
            {isRoot && !isMobile && (
              <div className="shrink-0 pr-4 md:pr-6">
                <PeriodoPopover activeTab={activeTab} />
              </div>
            )}
          </div>
        }
      >
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          <TabsContent value="visao-geral" className="mt-0 w-full focus-visible:ring-0">
            {activeTab === "visao-geral" && (
              <Suspense fallback={<Esqueleto forma="painel" />}>
                <VisaoGeral onNavigateTab={handleTabChange} onNovoLancamento={() => escolherNovo("despesa")} />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="lancamentos" className="mt-0 w-full focus-visible:ring-0">
            {activeTab === "lancamentos" && (
              <Suspense fallback={<Esqueleto forma="tabela" />}>
                <Lancamentos />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="conciliacao" className="mt-0 w-full focus-visible:ring-0">
            {activeTab === "conciliacao" && (
              <Suspense fallback={<Esqueleto forma="tabela" />}>
                <Conciliacao onIrParaCarteira={() => handleTabChange("carteira")} />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="folha-pagamento" className="mt-0 w-full focus-visible:ring-0">
            {activeTab === "folha-pagamento" && (
              <Suspense fallback={<Esqueleto forma="tabela" />}>
                <FolhaPagamento />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="carteira" className="mt-0 w-full focus-visible:ring-0">
            {activeTab === "carteira" && (
              <Suspense fallback={<Esqueleto forma="painel" />}>
                <Carteira />
              </Suspense>
            )}
          </TabsContent>

          <TabsContent value="relatorios" className="mt-0 w-full focus-visible:ring-0">
            {activeTab === "relatorios" && (
              <Suspense fallback={<Esqueleto forma="painel" />}>
                <Relatorios />
              </Suspense>
            )}
          </TabsContent>
        </Tabs>
      </PageLayout>

      {newTipo && (
        <LancamentoFormDialog
          open
          onOpenChange={(v) => !v && setNewTipo(null)}
          tipo={newTipo}
          onTipoChange={escolherNovo}
          onSaved={() => {
            setNewTipo(null);
            invalidateFinanceiro();
          }}
        />
      )}

      <TransferenciaFormDialog
        open={newTransferencia}
        onOpenChange={setNewTransferencia}
        onTipoChange={escolherNovo}
        onSaved={() => {
          setNewTransferencia(false);
          invalidateFinanceiro();
        }}
      />
    </FinanceFilterProvider>
  );
}
