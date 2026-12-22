import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Boxes,
  CalendarClock,
  ClipboardList,
  DraftingCompass,
  CloudRain,
  HardHat,
  LayoutList,
  FileText,
  MapPin,
  Pencil,
  Scale,
  Send,
  Trash2,
  User,
  Wallet,
  ListChecks,
} from "lucide-react";
import { PageLayout } from "@/components/PageLayout";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SectionTabs, type SectionTab } from "@/components/SectionTabs";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { useIsMobile } from "@/hooks/use-mobile";
import { useObra, useDeleteObra } from "@/pages/obras/hooks/useObras";
import { useObraTarefas } from "@/pages/obras/hooks/useObraTarefas";
import { useAlertasClimaCronograma } from "@/pages/obras/hooks/useAlertasClima";
import { formatDate } from "@/lib/format";
import { sensivelClimaLabel } from "@/lib/obras";
import { cn } from "@/lib/utils";
import { ObraFormDialog } from "../components/ObraFormDialog";
import { ObraAcessosTab } from "../components/ObraAcessosTab";
import { SolicitacoesDoCliente } from "@/components/portal/SolicitacoesDoCliente";
import { ObraTimelineTab } from "../components/ObraTimelineTab";
import { ObraDiarioTab } from "../components/ObraDiarioTab";
import { ObraCronogramaTab } from "../components/ObraCronogramaTab";
import { ObraProjetoTab } from "../components/ObraProjetoTab";
import { ObraTarefasTab } from "../components/ObraTarefasTab";
import { ObraContaTab } from "../components/ObraContaTab";
import { ObraCotacoesTab } from "../components/ObraCotacoesTab";
import { ObraEstoqueTab } from "../components/ObraEstoqueTab";
import { ObraRelatoriosTab } from "../components/ObraRelatoriosTab";
import { ObraResumoExecutivo } from "../components/ObraResumoExecutivo";

import { useNomeDaLista, usePouso } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";
const BREADCRUMB = [{ label: "Obras", to: "/obras" }];

export default function ObraDetalhePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const nomeDaLista = useNomeDaLista();
  usePouso(id);
  const { can } = usePermissions();
  const isMobile = useIsMobile();
  const canEdit = can("obras", "edit");
  const canDelete = can("obras", "delete");
  // Sub-features do módulo Obras (spec 035): a aba some quando desligada para a
  // empresa. Timeline ("Visão") é a base do módulo e segue só o gate de "obras".
  const showDiario = can("obras_diario", "view");
  const showCronograma = can("obras_cronograma", "view");
  const showCotacoes = can("obras_cotacoes", "view");
  const showProjeto = can("obras_projeto", "view");
  const showEstoque = can("obras_estoque", "view");
  // Conta da obra é dinheiro: além do módulo, exige acesso ao financeiro (ADR 0046),
  // mesma regra da RLS de obra_conta_lancamento.
  const showConta = can("obras_conta", "view") && can("financeiro");

  const { data: obra, isLoading } = useObra(id);
  usePageTitle(obra?.nome ?? "Obra");

  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") ?? "timeline";
  const setTab = (value: string) => {
    if (tab === value) return;
    const next = new URLSearchParams(searchParams);
    next.set("tab", value);
    next.delete("cotacao");
    setSearchParams(next, { replace: true });
  };
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const del = useDeleteObra();

  // Alertas de clima: etapas sensíveis do cronograma vs previsão (spec 040).
  const { data: tarefasObra = [] } = useObraTarefas(id);
  const alertasClima = useAlertasClimaCronograma(obra?.latitude, obra?.longitude, tarefasObra);

  if (isLoading) {
    return (
      <PageLayout header={nomeDaLista && <PageHeader title={nomeDaLista} breadcrumbs={BREADCRUMB} />}>
        <Esqueleto forma="detalhe" label="Carregando a obra" />
      </PageLayout>
    );
  }

  if (!obra || !id) {
    return (
      <PageLayout header={<PageHeader title="Obra não encontrada" breadcrumbs={BREADCRUMB} />}>
        <p className="text-sm text-muted-foreground">
          Esta obra não existe ou foi removida.{" "}
          <button onClick={() => navigate("/obras")} className="underline">
            Voltar para Obras
          </button>
        </p>
      </PageLayout>
    );
  }

  const handleDelete = async () => {
    try {
      await del.mutateAsync(obra.id);
      toast.success("Obra removida");
      navigate("/obras");
    } catch (e) {
      toast.error("Não foi possível remover", {
        description: e instanceof Error ? e.message : "Tente novamente",
      });
    }
  };

  // Abas de seção (SPEC 124): mesmas regras de visibilidade de antes, agora no slot do header.
  // Acessos de campo: o ultra_admin gerencia os de qualquer empresa (a RPC libera o ultra_admin com MFA).
  const mostrarAcessos = canEdit;

  const secoes: SectionTab[] = [
    { id: "timeline", label: "Visão geral", icon: LayoutList },
    ...(showDiario ? [{ id: "diario", label: "Diário", icon: ClipboardList }] : []),
    ...(showCronograma ? [{ id: "cronograma", label: "Cronograma", icon: CalendarClock }] : []),
    ...(showProjeto ? [{ id: "projeto", label: "Projeto", icon: DraftingCompass }] : []),
    { id: "tarefas", label: "Tarefas", icon: ListChecks },
    ...(showCotacoes ? [{ id: "cotacoes", label: "Cotações", icon: Scale }] : []),
    ...(showEstoque ? [{ id: "estoque", label: "Estoque", icon: Boxes }] : []),
    ...(showConta ? [{ id: "conta", label: "Financeiro", icon: Wallet }] : []),
    ...(showConta || showDiario ? [{ id: "relatorios", label: "Relatórios", icon: FileText }] : []),
    ...(obra.modelo_cobranca === "administracao" ? [{ id: "cliente", label: "Cliente", icon: Send }] : []),
    ...(mostrarAcessos ? [{ id: "acessos", label: "Acessos", icon: HardHat }] : []),
  ];

  return (
    <PageLayout
      tabs={<SectionTabs tabs={secoes} value={tab} onValueChange={setTab} ariaLabel="Seções da obra" />}
      header={
        <PageHeader title={obra.nome} breadcrumbs={BREADCRUMB}>
          {/* Ícone-only em mobile: os 3 botões com texto completo estouravam o
              header em 390px, escondidos até um swipe revelar (achado da
              auditoria, mesmo padrão já corrigido no cabeçalho do Gantt). */}
          <div className="flex items-center gap-2">
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                className={cn(isMobile && "w-9 px-0")}
                onClick={() => setEditOpen(true)}
                aria-label="Editar"
              >
                <Pencil className={cn("h-4 w-4", !isMobile && "mr-1.5")} />
                {!isMobile && "Editar"}
              </Button>
            )}
            {canDelete && (
              <Button
                variant="outline"
                size="sm"
                className={cn(isMobile && "w-9 px-0")}
                onClick={() => setConfirmDel(true)}
                aria-label="Excluir"
              >
                <Trash2 className={cn("h-4 w-4", !isMobile && "mr-1.5")} />
                {!isMobile && "Excluir"}
              </Button>
            )}
          </div>
        </PageHeader>
      }
    >
      {/* Dados da obra só na Visão: nas outras abas eram 40 px (3 linhas no celular) repetidos
          acima do conteúdo da aba. O nome já está no cabeçalho (auditoria, 2026-11). */}
      {tab === "timeline" && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <StatusBadge domain="obra" status={obra.status} />
          {obra.projeto?.nome && (
            <Link to={`/projetos/${obra.projeto.id}`} className="underline-offset-2 hover:underline">
              {obra.projeto.nome}
            </Link>
          )}
          <span className="inline-flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" />
            {obra.responsavel?.nome ?? "Sem responsável"}
          </span>
          {(obra.cidade || obra.localizacao) && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              {obra.localizacao || obra.cidade}
            </span>
          )}
          {(obra.data_inicio_prevista || obra.data_fim_prevista) && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" />
              {obra.data_inicio_prevista ? formatDate(obra.data_inicio_prevista) : "Sem início definido"} —{" "}
              {obra.data_fim_prevista ? formatDate(obra.data_fim_prevista) : "Sem fim definido"}
            </span>
          )}
        </div>
      )}

      {tab === "timeline" && (
        <ObraResumoExecutivo
          obraId={obra.id}
          fimPrevisto={obra.data_fim_prevista}
          tarefas={tarefasObra}
          comCusto={showConta}
        />
      )}

      {alertasClima.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-warning-soft bg-warning-soft/40 p-3">
          <div className="flex items-center gap-2 text-sm font-medium text-warning-strong">
            <CloudRain className="h-4 w-4" />
            Clima pode atrapalhar {alertasClima.length === 1 ? "uma etapa" : `${alertasClima.length} etapas`}
          </div>
          <ul className="space-y-0.5 text-sm text-ink/90">
            {alertasClima.slice(0, 4).map((a) => (
              <li key={a.tarefaId}>
                <span className="font-medium">{a.titulo}</span> ({sensivelClimaLabel(a.tipo)}): {a.detalhe} em{" "}
                {formatDate(a.data)}. Reprograme.
              </li>
            ))}
          </ul>
          {showCronograma && (
            <Button variant="outline" size="sm" className="mt-1" onClick={() => setTab("cronograma")}>
              Ver cronograma
            </Button>
          )}
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsContent value="timeline">
          <ObraTimelineTab obra={obra} onIrParaDiario={() => setTab("diario")} />
        </TabsContent>
        {showDiario && (
          <TabsContent value="diario">
            <ObraDiarioTab obraId={obra.id} canEdit={canEdit} />
          </TabsContent>
        )}
        {showCronograma && (
          <TabsContent value="cronograma">
            <ObraCronogramaTab
              obraId={obra.id}
              projetoId={obra.projeto_id}
              canEdit={canEdit}
              inicioPrevisto={obra.data_inicio_prevista}
              nomeDaObra={obra.nome}
            />
          </TabsContent>
        )}
        {showProjeto && (
          <TabsContent value="projeto">
            <ObraProjetoTab obraId={obra.id} empresaId={obra.empresa_id} canEdit={canEdit} />
          </TabsContent>
        )}
        <TabsContent value="tarefas">
          <ObraTarefasTab obraId={obra.id} aoMontarCronograma={() => setTab("cronograma")} />
        </TabsContent>
        {showCotacoes && (
          <TabsContent value="cotacoes">
            <ObraCotacoesTab obraId={obra.id} canEdit={canEdit} />
          </TabsContent>
        )}
        {showEstoque && (
          <TabsContent value="estoque">
            <ObraEstoqueTab obraId={obra.id} canEdit={canEdit} />
          </TabsContent>
        )}
        {showConta && (
          <TabsContent value="conta">
            <ObraContaTab obra={obra} canEdit={canEdit} />
          </TabsContent>
        )}
        {(showConta || showDiario) && (
          <TabsContent value="relatorios">
            <ObraRelatoriosTab
              obraId={obra.id}
              obraNome={obra.nome}
              mostrarFinanceiro={showConta}
              mostrarDiario={showDiario}
            />
          </TabsContent>
        )}
        {obra.modelo_cobranca === "administracao" && (
          <TabsContent value="cliente">
            <SolicitacoesDoCliente obraId={obra.id} />
          </TabsContent>
        )}
        {mostrarAcessos && (
          <TabsContent value="acessos">
            <ObraAcessosTab obraId={obra.id} empresaId={obra.empresa_id} canEdit={canEdit} />
          </TabsContent>
        )}
      </Tabs>

      <ObraFormDialog open={editOpen} onOpenChange={setEditOpen} obra={obra} />

      <ConfirmDialog
        open={confirmDel}
        onOpenChange={setConfirmDel}
        onConfirm={handleDelete}
        title="Excluir obra?"
        itemName={obra.nome}
        description="A obra sai da lista. O projeto e o financeiro não são afetados."
        variant="destructive"
        confirmText="Excluir"
        loading={del.isPending}
      />
    </PageLayout>
  );
}
