import { useContext, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { CalendarDays, Globe, Pause, Pencil, Play, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLayout } from "@/components/PageLayout";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { useRecentes } from "@/hooks/useRecentes";
import { useProjetoDetail } from "./hooks/useProjetoDetail";
import { ProjetoDetailHeader } from "./components/ProjetoDetailHeader";
import { ProjetoDetailInfo } from "./components/ProjetoDetailInfo";
import { useAmbientesDoCliente } from "./hooks/useAmbientesDoCliente";
import { AvisoFluxoAlterado } from "./components/AvisoFluxoAlterado";
import { AvisoProjetoDeExemplo } from "./components/AvisoProjetoDeExemplo";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { PainelProjetoCarregando } from "./components/PainelProjeto";
import { ProjetoDetailTabs } from "./components/ProjetoDetailTabs";
import { ProjetoFormDialog } from "./components/ProjetoFormDialog";
import { PausarProjetoDialog } from "./components/PausarProjetoDialog";
import { RetomarProjetoDialog } from "./components/RetomarProjetoDialog";
import { useProjetoPausas } from "./hooks/useProjetoPausas";
import { diasDePausa } from "@/pages/projetos/lib/pausa";
import { formatDateDisplay } from "@/lib/format";
import { useVerComoCliente } from "@/components/portal/useVerComoCliente";
import { AcessoPortalDialog } from "@/components/portal/AcessoPortalDialog";

import { useNomeDaLista, usePouso } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";

export default function ProjetoDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const nomeDaLista = useNomeDaLista();
  usePouso(id);
  const { can, isAdmin, role } = usePermissions();
  const podeEditarValor = can("financeiro");
  // Acesso ao portal: só admin e coordenador (as edge functions conferem de novo).
  const verComoCliente = useVerComoCliente();
  const podeDarAcessoPortal = isAdmin || role === "coordenador";

  const {
    projeto,
    loading,
    canEdit,
    disciplinasLegacy,
    dbDisciplinas,
    disciplinasCatalog,
    pessoas,
    getDbDisc,
    deadline,
    progress,
    margemBrutaPct,
    margemPrometidaPct,
    applyDiscStatusChange,
    handleRemoveDisc,
    handleAddDisc,
    handleSaveDiscChanges,
    handleAddResponsavel,
    handleRemoveResponsavel,
    handleQuickUpdateProjeto,
    handleQuickUpdateStatus,
    pendingReopenStatus,
    setPendingReopenStatus,
    applyStatusUpdate,
    clientes,
    currentUser,
    templatesData,
    refetchProjeto,
  } = useProjetoDetail(id);
  const { data: ambientes } = useAmbientesDoCliente(id);

  // Com o menu lateral fixo, Cronograma já é item dele: o botão do topo seria repetido.
  const { fixo: secoesNoMenu } = useContext(PainelDaPaginaContext);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  // Resumo dos indicadores mascarado como os cards ("ocultar valores").
  const [pausarOpen, setPausarOpen] = useState(false);
  const [retomarOpen, setRetomarOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const { aberta: pausaAberta } = useProjetoPausas(id);
  usePageTitle(projeto?.nome ? `Projeto · ${projeto.nome}` : "Projeto");

  // Recentes da home Início (spec 001): registra a visita quando o projeto carrega.
  const { registrar } = useRecentes();
  useEffect(() => {
    if (id && projeto?.nome) registrar({ tipo: "projeto", rota: `/projetos/${id}`, label: projeto.nome });
  }, [id, projeto?.nome, registrar]);

  if (!loading && !projeto) {
    return (
      <PageLayout>
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <p className="text-sm text-muted-foreground">Projeto não encontrado ou sem acesso.</p>
          <Button variant="outline" onClick={() => navigate("/projetos")}>
            Voltar para projetos
          </Button>
        </div>
      </PageLayout>
    );
  }

  if (loading || !projeto) {
    return (
      <PageLayout
        density="compact"
        header={
          nomeDaLista && <PageHeader title={nomeDaLista} breadcrumbs={[{ label: "Projetos", to: "/projetos" }]} />
        }
      >
        <PainelProjetoCarregando />
        <Esqueleto forma="detalhe" linhas={6} label="Carregando o projeto" />
      </PageLayout>
    );
  }

  const pausado = projeto.status === "Paralisado";
  const podePausar = !pausado && projeto.status !== "Concluído" && projeto.status !== "Cancelado";

  // Pausar e retomar passam pelos diálogos (motivo, antes e depois dos prazos),
  // nunca pela troca direta de status.
  const handleStatusDoCabecalho = (status: string) => {
    if (status === "Paralisado" && !pausado) return setPausarOpen(true);
    if (status !== "Paralisado" && pausado) return setRetomarOpen(true);
    handleQuickUpdateStatus(status);
  };

  const responsaveisDoProjeto = [
    ...new Map(dbDisciplinas.flatMap((d) => d.responsaveis ?? []).map((pessoa) => [pessoa.id, pessoa.nome])).values(),
  ];
  return (
    <PageLayout
      density="compact"
      header={
        <PageHeader
          title={projeto.nome}
          breadcrumbs={[{ label: "Projetos", to: "/projetos" }]}
          acoes={[
            ...(secoesNoMenu
              ? []
              : [{ label: "Cronograma", icon: CalendarDays, onClick: () => navigate("#cronograma") }]),
            ...(canEdit && pausado
              ? [{ label: "Retomar projeto", icon: Play, onClick: () => setRetomarOpen(true), destaque: true }]
              : []),
            ...(canEdit && podePausar
              ? [{ label: "Pausar projeto", icon: Pause, onClick: () => setPausarOpen(true) }]
              : []),
            ...(podeDarAcessoPortal && projeto.cliente_id
              ? [{ label: "Portal do cliente", icon: Globe, onClick: () => setPortalOpen(true) }]
              : []),
            ...(verComoCliente.pode && projeto.cliente_id
              ? [
                  {
                    label: "Ver como o cliente",
                    icon: Eye,
                    onClick: () => void verComoCliente.abrir(projeto.cliente_id!, `/cliente/projeto/${projeto.id}`),
                  },
                ]
              : []),
            ...(canEdit ? [{ label: "Editar", icon: Pencil, onClick: () => setIsEditDialogOpen(true) }] : []),
          ]}
        />
      }
    >
      {pausado && pausaAberta && (
        <div role="status" className="rounded-lg border border-status-paused bg-muted px-4 py-3 text-sm">
          <p className="font-semibold text-foreground">
            Projeto pausado desde {formatDateDisplay(pausaAberta.pausado_em)} ({diasDePausa(pausaAberta.pausado_em)}{" "}
            dias)
          </p>
          <p className="text-muted-foreground">Motivo: {pausaAberta.motivo}</p>
          <p className="text-muted-foreground">Os prazos ficam congelados até você retomar.</p>
        </div>
      )}

      <AvisoProjetoDeExemplo id={projeto.id} nome={projeto.nome} canEdit={canEdit} />
      <AvisoFluxoAlterado projetoId={projeto.id} canEdit={canEdit} />

      <ProjetoDetailTabs
        projeto={projeto}
        progresso={progress}
        indicadores={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ProjetoDetailHeader
              projeto={projeto}
              deadline={deadline}
              canEdit={canEdit}
              onUpdateStatus={handleStatusDoCabecalho}
              onUpdatePrioridade={(prioridade) => handleQuickUpdateProjeto({ prioridade })}
            />
            {responsaveisDoProjeto.length > 0 && (
              <p className="text-xs text-muted-foreground">Responsáveis · {responsaveisDoProjeto.join(", ")}</p>
            )}
          </div>
        }
        detalhes={
          <ProjetoDetailInfo
            projeto={projeto}
            ambientes={ambientes}
            canEdit={canEdit}
            veFinanceiro={podeEditarValor}
            onUpdatePrazo={(data_previsao) => handleQuickUpdateProjeto({ data_previsao })}
            onUpdateContrato={
              podeEditarValor ? (valor_contrato) => handleQuickUpdateProjeto({ valor_contrato }) : undefined
            }
            onUpdateArea={(area_m2) => handleQuickUpdateProjeto({ area_m2 })}
          />
        }
        financeiro={podeEditarValor ? { margem: margemBrutaPct, meta: margemPrometidaPct } : undefined}
        canEdit={canEdit}
        disciplinasLegacy={disciplinasLegacy}
        dbDisciplinas={dbDisciplinas}
        disciplinasCatalog={disciplinasCatalog}
        pessoas={pessoas}
        getDbDisc={getDbDisc}
        applyDiscStatusChange={applyDiscStatusChange}
        handleRemoveDisc={handleRemoveDisc}
        handleAddDisc={handleAddDisc}
        handleSaveDiscChanges={handleSaveDiscChanges}
        handleAddResponsavel={handleAddResponsavel}
        handleRemoveResponsavel={handleRemoveResponsavel}
      />

      <ProjetoFormDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        editProjeto={projeto}
        clientes={clientes}
        pessoas={pessoas}
        disciplinas={disciplinasCatalog}
        templatesData={templatesData}
        currentUser={currentUser}
        onSaved={refetchProjeto}
        existingDisciplinas={dbDisciplinas}
      />

      <PausarProjetoDialog projetoId={id} projetoNome={projeto.nome} open={pausarOpen} onOpenChange={setPausarOpen} />
      <RetomarProjetoDialog
        projetoId={id}
        dataPrevisao={projeto.data_previsao}
        open={retomarOpen}
        onOpenChange={setRetomarOpen}
      />

      {podeDarAcessoPortal && projeto.cliente_id && (
        <AcessoPortalDialog
          open={portalOpen}
          onOpenChange={setPortalOpen}
          clienteId={projeto.cliente_id}
          clienteNome={projeto.cliente_nome ?? "O cliente"}
          clienteEmail={projeto.cliente_email}
        />
      )}

      <ConfirmDialog
        open={pendingReopenStatus !== null}
        onOpenChange={(open) => !open && setPendingReopenStatus(null)}
        onConfirm={() => {
          if (pendingReopenStatus) void applyStatusUpdate(pendingReopenStatus, true);
          setPendingReopenStatus(null);
        }}
        variant="default"
        title="Reabrir projeto"
        description="Este projeto está marcado como concluído. Mudar o status agora limpa a data de conclusão registrada."
        confirmText="Reabrir"
      />
    </PageLayout>
  );
}
