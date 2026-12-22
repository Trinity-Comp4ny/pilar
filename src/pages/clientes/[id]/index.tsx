import { useState, useEffect } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDaFunction } from "@/lib/edgeError";
import { PageLayout } from "@/components/PageLayout";
import { PageHeader } from "@/components/PageHeader";
import { useRecentes } from "@/hooks/useRecentes";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SectionTabs, type SectionTab } from "@/components/SectionTabs";
import { Mail, Pencil, Trash2, User, FolderOpen, Banknote, Package, FileSignature, History } from "lucide-react";
import { useClienteDetalhe } from "@/pages/clientes/hooks/useClienteDetalhe";
import { usePermissions } from "@/hooks/usePermissions";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useClientes } from "@/hooks/useClientes";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ClienteMessageDialog } from "@/pages/clientes/ClienteMessageDialog";
import { ClienteFormDialog } from "@/pages/clientes/ClienteFormDialog";
import { EntregaFormDialog } from "@/components/portal/EntregaFormDialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { reportInvokeError } from "@/lib/monitoring";

import { useNomeDaLista, usePouso } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { ClienteVisaoGeral } from "./ClienteVisaoGeral";
import { ClienteHistorico } from "./ClienteHistorico";
import { AbaEntregas, AbaFinanceiro, AbaProjetos, AbaPropostas } from "./ClienteAbas";
import { useClienteRelacao } from "@/pages/clientes/hooks/useClienteRelacao";

// ─── Página Principal ─────────────────────────────────────────────────────────

const BREADCRUMB = [{ label: "Clientes", to: "/clientes" }];

export default function ClienteDetalhePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAdmin, role, can } = usePermissions();
  const canEdit = can("clientes", "edit");
  const canEditEntregas = can("portal_cliente", "edit");
  const isMobile = useIsMobile();
  const nomeDaLista = useNomeDaLista();
  usePouso(id);
  const [tab, setTab] = useState("visao-geral");
  const [novaEntregaProjetoId, setNovaEntregaProjetoId] = useState<string | null>(null);
  const [entregasRefreshKey, setEntregasRefreshKey] = useState<Record<string, number>>({});

  const { cliente, projetos, isLoadingProjetos, propostas, isLoadingPropostas, isLoadingCliente } = useClienteDetalhe(
    id!
  );

  const { data: relacao } = useClienteRelacao(
    id!,
    projetos.map((p) => p.id)
  );

  const clienteNomeCompleto = cliente
    ? `${cliente.nome}${cliente.sobrenome ? " " + cliente.sobrenome : ""}`
    : "Cliente";
  usePageTitle(clienteNomeCompleto);

  // Recentes da home Início (spec 001): registra a visita quando o cliente carrega.
  const { registrar } = useRecentes();
  useEffect(() => {
    if (id && cliente) registrar({ tipo: "cliente", rota: `/clientes/${id}`, label: clienteNomeCompleto });
  }, [id, cliente, clienteNomeCompleto, registrar]);

  const { deleteCliente } = useClientes();

  const [isMessageOpen, setIsMessageOpen] = useState(false);
  const [messageSubject, setMessageSubject] = useState("");
  const [messageText, setMessageText] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const closeMessageDialog = () => {
    setIsMessageOpen(false);
    setMessageSubject("");
    setMessageText("");
  };

  const handleSendMessage = async () => {
    if (!cliente || !messageText || !messageSubject) return;
    try {
      const { error } = await supabase.functions.invoke("send-manual-client-email", {
        body: { cliente_id: cliente.id, subject: messageSubject, message: messageText },
      });
      if (error) throw error;
      toast.success(`Mensagem enviada para ${clienteNomeCompleto}`);
    } catch (err) {
      reportInvokeError(err, "send-manual-client-email");
      toast.error("Não foi possível enviar a mensagem", {
        description: await mensagemDaFunction(err, "Tente novamente em instantes."),
      });
    }
    closeMessageDialog();
  };

  const handleDelete = async () => {
    if (!cliente) return;
    try {
      await deleteCliente(cliente.id);
      navigate("/gestao/clientes");
    } catch {
      // error handled by hook
    }
  };

  if (isLoadingCliente) {
    return (
      <PageLayout header={nomeDaLista && <PageHeader title={nomeDaLista} breadcrumbs={BREADCRUMB} />}>
        <Esqueleto forma="detalhe" label="Carregando o cliente" />
      </PageLayout>
    );
  }

  if (!cliente) {
    return (
      <PageLayout header={<PageHeader title="Cliente não encontrado" />}>
        <div className="p-6 text-muted-foreground text-sm">
          Cliente não encontrado.{" "}
          <button onClick={() => navigate("/gestao/clientes")} className="underline">
            Voltar para clientes
          </button>
        </div>
      </PageLayout>
    );
  }

  // Abas de seção (SPEC 124), no slot do header.
  const secoes: SectionTab[] = [
    { id: "visao-geral", label: "Visão geral", icon: User },
    {
      id: "projetos",
      label: "Projetos",
      icon: FolderOpen,
      badge: !isLoadingProjetos && projetos.length > 0 ? projetos.length : undefined,
    },
    {
      id: "propostas",
      label: "Propostas",
      icon: FileSignature,
      badge: !isLoadingPropostas && propostas.length > 0 ? propostas.length : undefined,
    },
    { id: "financeiro", label: "Financeiro", icon: Banknote },
    { id: "entregas", label: "Solicitações", icon: Package },
    { id: "historico", label: "Histórico", icon: History },
  ];

  return (
    <PageLayout
      tabs={<SectionTabs tabs={secoes} value={tab} onValueChange={setTab} ariaLabel="Seções do cliente" />}
      header={
        <PageHeader title={clienteNomeCompleto} breadcrumbs={BREADCRUMB}>
          {/* Ícone-only em mobile: os 3 botões com texto completo estouravam o
              header em 390px, escondidos até um swipe revelar (achado da
              auditoria, mesmo padrão já corrigido no cabeçalho do Gantt). */}
          <div className="flex items-center gap-2">
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                className={cn(isMobile && "w-9 px-0")}
                onClick={() => setIsMessageOpen(true)}
                aria-label="Mensagem"
              >
                <Mail className={cn("h-4 w-4", !isMobile && "mr-1.5")} />
                {!isMobile && "Mensagem"}
              </Button>
            )}
            {isAdmin && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(isMobile && "w-9 px-0")}
                  onClick={() => setIsEditOpen(true)}
                  aria-label="Editar"
                >
                  <Pencil className={cn("h-4 w-4", !isMobile && "mr-1.5")} />
                  {!isMobile && "Editar"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "text-danger-mid border-danger-mid-border hover:bg-danger-soft",
                    isMobile && "w-9 px-0"
                  )}
                  onClick={() => setConfirmDeleteOpen(true)}
                  aria-label="Excluir"
                >
                  <Trash2 className={cn("h-4 w-4", !isMobile && "mr-1.5")} />
                  {!isMobile && "Excluir"}
                </Button>
              </>
            )}
          </div>
        </PageHeader>
      }
    >
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        {/* Visão Geral */}
        <TabsContent value="visao-geral">
          <ClienteVisaoGeral
            cliente={cliente}
            podeGerirPortal={isAdmin || role === "coordenador"}
            projetos={projetos}
            propostas={propostas}
          />
        </TabsContent>

        <TabsContent value="projetos">
          <AbaProjetos
            projetos={projetos}
            carregando={isLoadingProjetos}
            onNovo={can("projetos", "create") ? () => navigate("/projetos?new=1") : undefined}
          />
        </TabsContent>

        <TabsContent value="propostas">
          <AbaPropostas
            propostas={propostas}
            carregando={isLoadingPropostas}
            onAbrir={() => navigate("/gestao/propostas")}
            onNova={can("propostas", "create") ? () => navigate("/gestao/propostas") : undefined}
          />
        </TabsContent>

        <TabsContent value="financeiro">
          <AbaFinanceiro
            recebiveis={relacao?.recebiveis ?? []}
            carregando={isLoadingProjetos}
            onAbrir={(link) => navigate(link)}
            onLancar={can("financeiro", "create") ? () => navigate("/financeiro?new=receita") : undefined}
          />
        </TabsContent>

        <TabsContent value="historico">
          <ClienteHistorico
            projetos={projetos}
            propostas={propostas}
            obras={relacao?.obras ?? []}
            recebiveis={relacao?.recebiveis ?? []}
            acessos={relacao?.acessosPortal ?? []}
          />
        </TabsContent>

        <TabsContent value="entregas">
          <AbaEntregas
            projetos={projetos}
            carregando={isLoadingProjetos}
            podeEditar={canEditEntregas}
            refreshKey={entregasRefreshKey}
            onNova={setNovaEntregaProjetoId}
          />
        </TabsContent>
      </Tabs>

      <ClienteMessageDialog
        open={isMessageOpen}
        cliente={cliente}
        subject={messageSubject}
        message={messageText}
        onSubjectChange={setMessageSubject}
        onMessageChange={setMessageText}
        onSend={handleSendMessage}
        onOpenChange={(v) => (v ? setIsMessageOpen(true) : closeMessageDialog())}
      />

      <ClienteFormDialog open={isEditOpen} onOpenChange={setIsEditOpen} cliente={cliente} />

      {novaEntregaProjetoId && (
        <EntregaFormDialog
          open={novaEntregaProjetoId !== null}
          onOpenChange={(v) => !v && setNovaEntregaProjetoId(null)}
          projetoId={novaEntregaProjetoId}
          onCreated={() =>
            setEntregasRefreshKey((prev) => ({
              ...prev,
              [novaEntregaProjetoId]: (prev[novaEntregaProjetoId] ?? 0) + 1,
            }))
          }
        />
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        onConfirm={handleDelete}
        title="Excluir cliente"
        description="Tem certeza que deseja excluir este cliente? Esta ação não pode ser desfeita."
        confirmText="Excluir"
        cancelText="Cancelar"
      />
    </PageLayout>
  );
}
