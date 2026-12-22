import { useCallback, useMemo, useState } from "react";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import {
  CalendarRange,
  Calculator,
  FileSpreadsheet,
  GanttChart,
  GitBranch,
  List,
  ListTree,
  Save,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RowActions } from "@/components/data/RowActions";
import { useIsMobile } from "@/hooks/use-mobile";
import { EmptyState } from "@/components/EmptyState";
import { caminhoDoNo, montarArvoreCronograma } from "@/pages/obras/lib/obraArvore";
import { useObraFrentes } from "@/pages/obras/hooks/useObraFrentes";
import { usePermissions } from "@/hooks/usePermissions";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { useObraConta } from "@/pages/obras/hooks/useObraConta";
import { useObraOrcamento, useSaveOrcamentoEtapa } from "@/pages/obras/hooks/useObraOrcamento";
import { achatarOrcado, montarOrcadoRealizado } from "@/lib/orcadoRealizado";
import { calcularSaldoConta, realizadoPorEtapa, SEM_ETAPA } from "@/lib/obras";
import { agruparPlanejamentoManual, useObraPlanejamentoMes } from "@/pages/obras/hooks/useObraPlanejamentoMes";
import { montarFisicoFinanceiro, periodosPorNo } from "@/pages/obras/lib/fisicoFinanceiro";
import { useObraTarefas } from "@/pages/obras/hooks/useObraTarefas";
import { usePessoasEmpresa } from "@/hooks/tarefas/useTarefas";
import { AplicarFluxoObraDialog } from "./AplicarFluxoObraDialog";
import { SalvarComoFluxoDialog } from "./SalvarComoFluxoDialog";
import { useFluxosObra } from "@/pages/obras/hooks/useFluxosObra";
import { ImportarCronogramaDialog } from "./ImportarCronogramaDialog";
import { Recolhivel } from "@/components/motion/Recolhivel";
import { PreencherOrcado } from "./PreencherOrcado";
import { ObraOrcadoRealizadoCard } from "./ObraOrcadoRealizado";
import { ObraFisicoFinanceiro } from "./ObraFisicoFinanceiro";
import { CronogramaLista } from "./cronograma/CronogramaLista";
import { CronogramaSemanas } from "./cronograma/CronogramaSemanas";
import { CronogramaGantt } from "./cronograma/CronogramaGantt";
import { useCronogramaAcoes } from "./cronograma/useCronogramaAcoes";

type Visao = "lista" | "gantt" | "orcamento";
const VISAO_KEY = "pilar:obra-cronograma-visao";

function visaoSalva(): Visao {
  try {
    return localStorage.getItem(VISAO_KEY) === "gantt" ? "gantt" : "lista";
  } catch {
    return "lista";
  }
}

/**
 * Cronograma da obra em quatro níveis (spec 111): fase > etapa > serviço > tarefa.
 * A Lista é onde se monta e marca o checklist; o Gantt é onde se lê e ajusta prazo.
 * As duas leem a mesma árvore e o mesmo estado de recolhido.
 */
const CRONOGRAMA_VISOES: ViewOption<Visao>[] = [
  { value: "lista", label: "Lista", icon: List },
  { value: "gantt", label: "Gantt", icon: GanttChart },
];
const VISOES_CELULAR: ViewOption<Visao>[] = [
  CRONOGRAMA_VISOES[0],
  { value: "gantt", label: "Semanas", icon: CalendarRange },
];
/** Orçado x realizado + físico-financeiro: só aparece para quem vê dinheiro da obra. */
const VISAO_ORCAMENTO: ViewOption<Visao> = { value: "orcamento", label: "Orçamento", icon: Wallet };

export function ObraCronogramaTab({
  obraId,
  projetoId,
  canEdit,
  inicioPrevisto,
  nomeDaObra,
}: {
  obraId: string;
  projetoId: string | null;
  canEdit: boolean;
  /** Início previsto da obra: sugestão de data ao aplicar um fluxo. */
  inicioPrevisto?: string | null;
  nomeDaObra?: string;
}) {
  const { data: nos = [], isLoading } = useObraFrentes(obraId);
  const { data: tarefas = [] } = useObraTarefas(obraId);
  const { data: pessoas = [] } = usePessoasEmpresa();
  const acoes = useCronogramaAcoes(obraId, projetoId, nos);

  // Financeiro dentro do cronograma: orçado e realizado de cada fase, etapa e serviço (só para quem vê dinheiro).
  const { can } = usePermissions();
  const veFinanceiro = can("obras_conta", "view") && can("financeiro");
  const formatCurrency = useMoneyMask();
  const { data: lancamentos = [] } = useObraConta(veFinanceiro ? obraId : undefined);
  const { data: orcamentos = [] } = useObraOrcamento(veFinanceiro ? obraId : undefined);
  const { data: planejamentoManual } = useObraPlanejamentoMes(veFinanceiro ? obraId : undefined);
  const saveOrcamento = useSaveOrcamentoEtapa(obraId);
  const [preenchendo, setPreenchendo] = useState(false);
  const orcado = useMemo(() => {
    if (!veFinanceiro) return null;
    const prev = new Map(orcamentos.map((o) => [o.obra_frente_id, Number(o.valor_previsto)]));
    const real = realizadoPorEtapa(lancamentos);
    return montarOrcadoRealizado(nos, prev, real, real[SEM_ETAPA] ?? 0);
  }, [veFinanceiro, nos, orcamentos, lancamentos]);
  const despesasDoGantt = useMemo(
    () => lancamentos.filter((l) => l.tipo === "despesa").map((l) => ({ data: l.data, valor: Number(l.valor) })),
    [lancamentos]
  );
  const financeiro = useMemo(
    () =>
      orcado
        ? new Map(achatarOrcado(orcado.raizes).map((l) => [l.no.id, { previsto: l.previsto, realizado: l.realizado }]))
        : undefined,
    [orcado]
  );

  const [visaoEscolhida, setVisao] = useState<Visao>(visaoSalva);
  // Sem permissão financeira a visão Orçamento some, e quem a tinha escolhida volta para a lista.
  const visao: Visao = visaoEscolhida === "orcamento" && !orcado ? "lista" : visaoEscolhida;
  // Recolhidos por id. Vazio = tudo aberto.
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [importando, setImportando] = useState(false);
  const [aplicandoFluxo, setAplicandoFluxo] = useState(false);
  const [salvandoFluxo, setSalvandoFluxo] = useState(false);
  const { data: fluxos = [] } = useFluxosObra();
  const [adicionando, setAdicionando] = useState<{ parentId: string | null } | null>(null);

  const { fases, soltas } = useMemo(() => montarArvoreCronograma(nos, tarefas), [nos, tarefas]);

  // Mesma conta da grade Físico-financeiro (spec 165): o Gantt só mostra o resultado, com o ajuste manual junto.
  const fisicoFinanceiro = useMemo(() => {
    if (!orcado) return null;
    return montarFisicoFinanceiro(
      orcado.raizes,
      periodosPorNo(fases),
      agruparPlanejamentoManual(planejamentoManual ?? [])
    );
  }, [orcado, fases, planejamentoManual]);
  const servicos = useMemo(() => nos.filter((n) => n.nivel === "servico"), [nos]);
  const caminho = useCallback((id: string) => caminhoDoNo(nos, id), [nos]);

  // Barra de Gantt não cabe em 390 px: no celular a mesma visão vira a lista por semana.
  const celular = useIsMobile();
  const visoes = celular ? VISOES_CELULAR : CRONOGRAMA_VISOES;

  const trocarVisao = (v: Visao) => {
    setVisao(v);
    try {
      localStorage.setItem(VISAO_KEY, v);
    } catch {
      // Sem storage (modo privado): a escolha vale só nesta sessão.
    }
  };

  const toggle = useCallback(
    (id: string) =>
      setRecolhidos((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    []
  );

  const expandir = useCallback(
    (id: string) =>
      setRecolhidos((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      }),
    []
  );

  if (isLoading) return <Skeleton className="h-40 w-full rounded-2xl" />;

  const dialogoImportar = canEdit && (
    <ImportarCronogramaDialog
      open={importando}
      onOpenChange={setImportando}
      obraId={obraId}
      projetoId={projetoId}
      fasesExistentes={fases.length}
    />
  );

  const dialogosFluxo = canEdit && (
    <>
      <AplicarFluxoObraDialog
        key={`aplicar-${aplicandoFluxo}`}
        open={aplicandoFluxo}
        onOpenChange={setAplicandoFluxo}
        obraId={obraId}
        projetoId={projetoId}
        fasesExistentes={fases.length}
        inicioPadrao={inicioPrevisto}
      />
      {salvandoFluxo && (
        <SalvarComoFluxoDialog
          open
          onOpenChange={setSalvandoFluxo}
          nos={nos}
          tarefas={tarefas}
          nomeSugerido={nomeDaObra ?? "da obra"}
          obraId={obraId}
        />
      )}
    </>
  );

  if (fases.length === 0 && soltas.length === 0 && adicionando === null) {
    return (
      <>
        <EmptyState
          icon={ListTree}
          title="Monte o cronograma da obra"
          description="Comece pela fase (ex.: Estrutura). Dentro dela vêm as etapas (Fundação), os serviços (Sapatas) e as tarefas que a equipe marca como feitas."
          action={
            canEdit
              ? { label: "Criar primeira fase", onClick: () => setAdicionando({ parentId: null }), variant: "brand" }
              : undefined
          }
        >
          {canEdit && (
            <Button variant="outline" className="mt-2" onClick={() => setImportando(true)}>
              <FileSpreadsheet className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Importar de planilha
            </Button>
          )}
        </EmptyState>
        {dialogoImportar}
      </>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <ViewSwitcher
          options={orcado ? [...visoes, VISAO_ORCAMENTO] : visoes}
          value={visao}
          onChange={trocarVisao}
          ariaLabel="Visão do cronograma"
        />
        {canEdit && (
          <RowActions
            label="cronograma"
            actions={[
              {
                label: "Aplicar fluxo",
                icon: GitBranch,
                onClick: () => setAplicandoFluxo(true),
                hidden: fluxos.length === 0,
              },
              { label: "Salvar como fluxo", icon: Save, onClick: () => setSalvandoFluxo(true) },
              { label: "Importar planilha", icon: FileSpreadsheet, onClick: () => setImportando(true) },
            ]}
          />
        )}
      </div>

      {orcado && (
        <div className="grid grid-cols-3 gap-3 rounded-2xl border border-black/5 bg-white p-4 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Orçado</p>
            <p className="font-semibold tabular-nums text-ink">
              {orcado.totalPrevisto > 0 ? formatCurrency(orcado.totalPrevisto) : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Realizado</p>
            <p
              className={
                orcado.totalPrevisto > 0 && orcado.totalRealizado > orcado.totalPrevisto
                  ? "font-semibold tabular-nums text-danger-strong"
                  : "font-semibold tabular-nums text-ink"
              }
            >
              {formatCurrency(orcado.totalRealizado)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Saldo da conta</p>
            <p className="font-semibold tabular-nums text-ink">{formatCurrency(calcularSaldoConta(lancamentos))}</p>
          </div>
        </div>
      )}

      {visao === "orcamento" && orcado ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Orçado, realizado e desembolso planejado por mês, na mesma árvore do cronograma.
            </p>
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                aria-expanded={preenchendo}
                onClick={() => setPreenchendo(!preenchendo)}
              >
                <Calculator className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Orçado pela estimativa
              </Button>
            )}
          </div>
          <Recolhivel aberto={preenchendo}>
            {preenchendo && <PreencherOrcado onFechar={() => setPreenchendo(false)} obraId={obraId} />}
          </Recolhivel>
          <ObraOrcadoRealizadoCard
            dados={orcado}
            canEdit={canEdit}
            onSave={(id, v) => saveOrcamento.mutate({ obraFrenteId: id, valorPrevisto: v })}
          />
          <ObraFisicoFinanceiro
            obraId={obraId}
            onIrParaCronograma={() => trocarVisao("lista")}
            canEdit={canEdit}
            obraNome={nomeDaObra}
          />
        </div>
      ) : visao === "lista" ? (
        <CronogramaLista
          fases={fases}
          soltas={soltas}
          servicos={servicos}
          caminho={caminho}
          recolhidos={recolhidos}
          onToggle={toggle}
          onExpandir={expandir}
          canEdit={canEdit}
          pessoas={pessoas}
          acoes={acoes}
          adicionando={adicionando}
          setAdicionando={setAdicionando}
          financeiro={financeiro}
        />
      ) : celular ? (
        <CronogramaSemanas fases={fases} soltas={soltas} onIrParaLista={() => trocarVisao("lista")} />
      ) : (
        <CronogramaGantt
          nomeArquivo={`cronograma-${nomeDaObra ?? "obra"}`}
          fases={fases}
          recolhidos={recolhidos}
          onToggle={toggle}
          canEdit={canEdit}
          acoes={acoes}
          onIrParaLista={() => trocarVisao("lista")}
          orcado={orcado}
          fisicoFinanceiro={fisicoFinanceiro}
          despesas={despesasDoGantt}
        />
      )}
      {dialogoImportar}
      {dialogosFluxo}
    </div>
  );
}
