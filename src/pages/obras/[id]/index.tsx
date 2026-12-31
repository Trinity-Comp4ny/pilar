import { useContext, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  CalendarClock,
  ClipboardList,
  DraftingCompass,
  CloudRain,
  LayoutList,
  Eye,
  FileText,
  MapPin,
  Pencil,
  Plus,
  ShoppingCart,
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
import { useVerComoCliente } from "@/components/portal/useVerComoCliente";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useRecentes } from "@/hooks/useRecentes";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePermissions } from "@/hooks/usePermissions";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { useObra, useDeleteObra } from "@/pages/obras/hooks/useObras";
import { useClienteDaObra } from "@/pages/obras/hooks/useClienteDaObra";
import { useObraTarefas } from "@/pages/obras/hooks/useObraTarefas";
import { useAlertasClimaCronograma } from "@/pages/obras/hooks/useAlertasClima";
import { formatDate } from "@/lib/format";
import { resumoDoAlerta } from "@/pages/obras/lib/clima";
import { sensivelClimaLabel } from "@/lib/obras";
import { ObraFormDialog } from "../components/ObraFormDialog";
import { RegistrarDia } from "../components/RegistrarDia";
import { PainelObra, PainelObraCarregando } from "../components/PainelObra";
import { ObraClienteTab } from "../components/ObraClienteTab";
import { ObraTimelineTab } from "../components/ObraTimelineTab";
import { ObraDiarioTab } from "../components/ObraDiarioTab";
import { ObraCronogramaTab } from "../components/ObraCronogramaTab";
import { ObraProjetoTab } from "../components/ObraProjetoTab";
import { ObraTarefasTab } from "../components/ObraTarefasTab";
import { ObraContaTab } from "../components/ObraContaTab";
import { ObraComprasTab } from "../components/ObraComprasTab";
import { ObraRelatoriosTab } from "../components/ObraRelatoriosTab";
import { ClimaHoje } from "../components/ClimaHoje";
import { ObraResumoExecutivo } from "../components/ObraResumoExecutivo";

import { useNomeDaLista, usePouso } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";
const ABA_ANTIGA: Record<string, string> = { acessos: "cliente", cotacoes: "compras", estoque: "compras" };
const BREADCRUMB = [{ label: "Obras", to: "/obras" }];

export default function ObraDetalhePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const nomeDaLista = useNomeDaLista();
  usePouso(id);
  const { can } = usePermissions();
  // Com o menu lateral fixo, as seções moram nele e a linha de abas sai da página.
  const { fixo: secoesNoMenu } = useContext(PainelDaPaginaContext);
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
  const { registrar } = useRecentes();
  useEffect(() => {
    if (id && obra?.nome) registrar({ tipo: "obra", rota: `/obras/${id}`, label: obra.nome });
  }, [id, obra?.nome, registrar]);

  const [searchParams, setSearchParams] = useSearchParams();
  // Abas que viraram parte de outra: o endereço antigo (e-mail, aviso, favorito) abre a seção que a recebeu.
  const pedida = searchParams.get("tab") ?? "timeline";
  const tab = ABA_ANTIGA[pedida] ?? pedida;
  const setTab = (value: string) => {
    if (tab === value) return;
    const next = new URLSearchParams(searchParams);
    next.set("tab", value);
    next.delete("cotacao");
    setSearchParams(next, { replace: true });
  };
  const [editOpen, setEditOpen] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const del = useDeleteObra();
  // No celular o botão do topo flutua; no Diário esse lugar é do "Gravar registro".
  const isMobile = useIsMobile();
  const podeRegistrarDia = canEdit && showDiario;
  const verComoCliente = useVerComoCliente();
  const { data: cliente } = useClienteDaObra(
    verComoCliente.pode ? (obra?.cliente_id ?? null) : null,
    verComoCliente.pode ? (obra?.projeto_id ?? null) : null
  );

  // Alertas de clima: etapas sensíveis do cronograma vs previsão (spec 040).
  const { data: tarefasObra = [] } = useObraTarefas(id);
  const alertasClima = useAlertasClimaCronograma(obra?.latitude, obra?.longitude, tarefasObra);

  if (isLoading) {
    return (
      <PageLayout header={nomeDaLista && <PageHeader title={nomeDaLista} breadcrumbs={BREADCRUMB} />}>
        <PainelObraCarregando />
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
  // Cliente e acessos: o ultra_admin gerencia os de qualquer empresa (a RPC libera o ultra_admin com MFA).
  const comPedidos = obra.modelo_cobranca === "administracao";
  const mostrarCliente = canEdit || comPedidos;

  const secoes: SectionTab[] = [
    { id: "timeline", label: "Visão geral", icon: LayoutList },
    ...(showDiario ? [{ id: "diario", label: "Diário", icon: ClipboardList }] : []),
    ...(showCronograma ? [{ id: "cronograma", label: "Cronograma", icon: CalendarClock }] : []),
    ...(showProjeto ? [{ id: "projeto", label: "Projeto", icon: DraftingCompass }] : []),
    { id: "tarefas", label: "Tarefas", icon: ListChecks },
    ...(showCotacoes || showEstoque ? [{ id: "compras", label: "Compras", icon: ShoppingCart }] : []),
    ...(showConta ? [{ id: "conta", label: "Financeiro", icon: Wallet }] : []),
    { id: "relatorios", label: "Relatórios", icon: FileText },
    ...(mostrarCliente ? [{ id: "cliente", label: "Cliente e acessos", icon: Send }] : []),
  ];

  return (
    <PageLayout
      tabs={
        !secoesNoMenu && <SectionTabs tabs={secoes} value={tab} onValueChange={setTab} ariaLabel="Seções da obra" />
      }
      header={
        <PageHeader
          title={obra.nome}
          breadcrumbs={BREADCRUMB}
          situacao={
            <>
              <StatusBadge domain="obra" status={obra.status} />
              <span className="tabular-nums">
                {[`${obra.avanco}%`, obra.data_fim_prevista && `entrega ${formatDate(obra.data_fim_prevista)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </>
          }
          acoes={[
            ...(verComoCliente.pode && cliente
              ? [
                  {
                    label: "Ver como o cliente",
                    icon: Eye,
                    onClick: () =>
                      void verComoCliente.abrir(cliente.id, comPedidos ? `/cliente/obra/${obra.id}` : undefined),
                  },
                ]
              : []),
            ...(canEdit ? [{ label: "Editar", icon: Pencil, onClick: () => setEditOpen(true), noMenu: true }] : []),
            ...(canDelete
              ? [{ label: "Excluir", icon: Trash2, onClick: () => setConfirmDel(true), perigo: true }]
              : []),
          ]}
          primaryAction={
            podeRegistrarDia && !(isMobile && tab === "diario")
              ? { label: "Registrar dia", icon: Plus, onClick: () => setRegistrando(true) }
              : undefined
          }
        />
      }
    >
      <PainelObra
        nome={obra.nome}
        projeto={obra.projeto?.nome}
        avanco={obra.avanco}
        secaoAtiva={tab}
        secoes={secoes.map((s) => s.id)}
      />
      {/* Dados da obra só na Visão: nas outras abas eram 40 px (3 linhas no celular) repetidos
          acima do conteúdo da aba. O nome já está no cabeçalho (auditoria, 2026-11). */}
      {tab === "timeline" && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {/* Na tela larga a situação está ao lado do nome. */}
          <span className="lg:hidden">
            <StatusBadge domain="obra" status={obra.status} />
          </span>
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
          {can("obras_clima", "view") && <ClimaHoje latitude={obra.latitude} longitude={obra.longitude} />}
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
                <span className="font-medium">{a.titulo}</span> ({sensivelClimaLabel(a.tipo)}): {resumoDoAlerta(a)}{" "}
                {formatDate(a.data)}.{a.motivo === "chuva" && ` ${a.detalhe}.`}{" "}
                {a.nivel === "possivel" ? "Acompanhe." : "Decida se mantém a etapa ou muda a data."}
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
          <ObraTimelineTab obra={obra} onRegistrarDia={podeRegistrarDia ? () => setRegistrando(true) : undefined} />
        </TabsContent>
        {showDiario && (
          <TabsContent value="diario">
            <ObraDiarioTab obraId={obra.id} projetoId={obra.projeto_id} canEdit={canEdit} />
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
        {(showCotacoes || showEstoque) && (
          <TabsContent value="compras">
            <ObraComprasTab obraId={obra.id} canEdit={canEdit} comCotacoes={showCotacoes} comEstoque={showEstoque} />
          </TabsContent>
        )}
        {showConta && (
          <TabsContent value="conta">
            <ObraContaTab obra={obra} canEdit={canEdit} />
          </TabsContent>
        )}
        <TabsContent value="relatorios">
          <ObraRelatoriosTab
            obraId={obra.id}
            obraNome={obra.nome}
            mostrarFinanceiro={showConta}
            mostrarDiario={showDiario}
            mostrarSemanal={showDiario && canEdit && can("portal_cliente", "edit")}
            noPortal={comPedidos && obra.visivel_portal && !!obra.cliente_id}
          />
        </TabsContent>
        {mostrarCliente && (
          <TabsContent value="cliente">
            <ObraClienteTab
              obraId={obra.id}
              empresaId={obra.empresa_id}
              clienteId={obra.cliente_id}
              projetoId={obra.projeto_id}
              canEdit={canEdit}
              comPedidos={comPedidos}
            />
          </TabsContent>
        )}
      </Tabs>

      {registrando && <RegistrarDia obraId={obra.id} onFechar={() => setRegistrando(false)} />}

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
