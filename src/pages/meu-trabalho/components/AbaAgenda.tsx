import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ViewSwitcher } from "@/components/ViewSwitcher";
import { useIsMobile } from "@/hooks/use-mobile";
import { addDays as addDiasFns, format, startOfDay } from "date-fns";
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Video } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  type CamadaId,
  type PrazoEvento,
  buildEventosDisciplinas,
  buildEventosTarefas,
  filtrarVisiveis,
  groupByDia,
} from "@/components/calendario/eventos";
import {
  VIEW_LABEL,
  type CalendarioView,
  labelPeriodo,
  useCalendarioNav,
  useCamadasVisiveis,
  useDiasComEvento,
} from "@/components/calendario/useCalendario";
import { AgendasEquipe } from "@/components/calendario/AgendasEquipe";
import { type ColegaSelecionado, buildEventosColegas, proximaCor } from "@/components/calendario/agendaColegas";
import { CalendarioSidebar } from "@/components/calendario/CalendarioSidebar";
import { CalendarioLegenda } from "@/components/calendario/EventoItem";
import { MesView } from "@/components/calendario/MesView";
import { SemanaView } from "@/components/calendario/SemanaView";
import { AgendaView } from "@/components/calendario/AgendaView";
import {
  usePessoasEmpresa,
  useProjetosLite,
  useDisciplinas,
  useTarefas,
  useTarefaMutations,
  type TarefaInput,
  type TarefaItem,
} from "@/hooks/tarefas/useTarefas";
import { useEtapas } from "@/hooks/tarefas/useEtapas";
import { TarefaDialog } from "@/components/tarefas/TarefaDialog";
import { NovoNoDia } from "./NovoNoDia";
import { NovaTarefaNoDia, type NovaTarefaNoDiaDados } from "./NovaTarefaNoDia";
import {
  CHAVE_EVENTOS_AGENDA,
  CHAVE_STATUS_AGENDA,
  useAgendasColegas,
  useAgendasDaConta,
  useEventosColegas,
  useEventosAgenda,
  useStatusAgenda,
} from "@/hooks/useGoogleAgenda";
import { buildEventosReunioes, conectarGoogleAgenda, sincronizarAgenda, type EventoAgenda } from "@/lib/googleAgenda";
import { ReuniaoDialog } from "./ReuniaoDialog";
import { getSafeErrorMessage } from "@/lib/safeError";
import { formatDiaMesLongo, formatDiaMesAnoCurto } from "@/lib/format";

type Props = {
  pessoaIds: string[] | null;
  minhaPessoaId: string | null;
  canEdit: boolean;
  /** Empresa só-Gestão (sem módulo Projetos) não tem camada de disciplinas. */
  temProjetos: boolean;
  /** Só admin escolhe o responsável de uma tarefa nova (igual ao formulário completo). */
  podeEscolherResponsavel?: boolean;
  /** Onde pôr a navegação do calendário (barra de filtros da página). Sem isto, fica acima da agenda. */
  toolbarSlot?: HTMLElement | null;
};

/**
 * Aba Agenda: o mesmo motor do /calendario, mas com escopo pessoal. Mostra as
 * minhas disciplinas e as minhas tarefas com prazo, cada uma numa camada que dá
 * pra ligar/desligar. Clicar numa tarefa abre a edição; numa disciplina, o
 * projeto de origem.
 */
export function AbaAgenda({
  pessoaIds,
  minhaPessoaId,
  canEdit,
  temProjetos,
  podeEscolherResponsavel = false,
  toolbarSlot,
}: Props) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { data: disciplinas } = useDisciplinas(temProjetos ? pessoaIds : null, { enabled: temProjetos });
  const { data: tarefas } = useTarefas(pessoaIds);
  const { data: pessoas } = usePessoasEmpresa();
  const { data: projetos } = useProjetosLite();
  const { data: etapas } = useEtapas();
  const { atualizar, criar } = useTarefaMutations();
  const queryClient = useQueryClient();
  // Google Agenda da própria pessoa (SPEC 164): reuniões viram mais uma camada.
  const { data: statusAgenda } = useStatusAgenda();
  const agendaConectada = !!statusAgenda?.conectado;
  const { data: reunioes } = useEventosAgenda(agendaConectada);
  const { data: agendasDaConta } = useAgendasDaConta(agendaConectada);
  const [conectandoAgenda, setConectandoAgenda] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  // Diálogo da reunião: null fechado; "nova" ou a reunião aberta.
  const [reuniaoAberta, setReuniaoAberta] = useState<EventoAgenda | "nova" | null>(null);
  // Dia em que a reunião nova nasce: o do "+" clicado, ou o do cursor pelo botão do cabeçalho.
  const [diaReuniao, setDiaReuniao] = useState<string | null>(null);
  const abrirNovaReuniao = (dia: Date) => {
    setDiaReuniao(format(dia, "yyyy-MM-dd"));
    setReuniaoAberta("nova");
  };

  const camadas: CamadaId[] = [
    ...(temProjetos ? (["disciplina"] as const) : []),
    "tarefa",
    ...(agendaConectada ? (["reuniao"] as const) : []),
  ];
  const { cursor, setCursor, view, setView, step, goHoje } = useCalendarioNav();
  const { visiveis, toggle } = useCamadasVisiveis({ disciplina: true, tarefa: true, reuniao: true });

  // Agendas da equipe: quem foi adicionado fica salvo neste navegador, por pessoa logada.
  const { data: colegasDisponiveis = [] } = useAgendasColegas();
  const chaveColegas = `pilar.agenda.colegas.${minhaPessoaId ?? "eu"}`;
  const [colegas, setColegas] = useState<ColegaSelecionado[]>(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(chaveColegas) ?? "[]");
      return Array.isArray(salvo) ? salvo : [];
    } catch {
      return [];
    }
  });
  const salvarColegas = (lista: ColegaSelecionado[]) => {
    setColegas(lista);
    try {
      localStorage.setItem(chaveColegas, JSON.stringify(lista));
    } catch {
      // armazenamento cheio ou bloqueado: a escolha vale só nesta sessão
    }
  };
  // Janela de ±30 dias em volta do cursor (o banco aceita até 62 dias).
  const janelaInicio = startOfDay(addDiasFns(cursor, -30)).toISOString();
  const janelaFim = startOfDay(addDiasFns(cursor, 30)).toISOString();
  const idsVisiveis = colegas.filter((c) => c.visivel).map((c) => c.usuarioId);
  const { data: eventosColegas } = useEventosColegas(idsVisiveis, janelaInicio, janelaFim);

  const [tarefaAberta, setTarefaAberta] = useState<TarefaItem | null>(null);
  // Formulário completo aberto pelo "Mais campos" do quadro curto: nasce com o prazo do dia.
  const [novaNoDia, setNovaNoDia] = useState<{ prazo: string; titulo: string } | null>(null);

  // Mês/Semana usam grid de 7 colunas fixas: ilegível em 390px (achado da
  // auditoria mobile). Agenda já é responsiva, então em mobile ela é a única
  // opção; a view muda sozinha se o usuário girar a tela ou entrar direto
  // pelo celular com uma view salva de outra sessão em desktop.
  useEffect(() => {
    if (isMobile && view !== "agenda") setView("agenda");
  }, [isMobile, view, setView]);

  const eventos = useMemo(() => {
    const eventosDisc = buildEventosDisciplinas(
      (disciplinas ?? []).map((d) => ({
        id: d.id,
        titulo: d.titulo,
        prazo: d.prazo,
        concluida: d.status_bucket === "concluida",
        pausada: /pausad/i.test(d.status_raw ?? ""),
        projetoId: d.projeto_id,
        projetoNome: d.projeto_nome,
      }))
    );
    const eventosTar = buildEventosTarefas(
      (tarefas ?? []).map((t) => ({
        id: t.id,
        titulo: t.titulo,
        prazo: t.prazo,
        horaInicio: t.hora_inicio,
        horaFim: t.hora_fim,
        concluida: t.status === "concluida",
        projetoNome: t.projeto?.nome ?? null,
      }))
    );
    const eventosReuniao = agendaConectada ? buildEventosReunioes(reunioes ?? []) : [];
    return [
      ...filtrarVisiveis([...eventosReuniao, ...eventosDisc, ...eventosTar], visiveis),
      ...buildEventosColegas(eventosColegas ?? [], colegas),
    ];
  }, [disciplinas, tarefas, reunioes, agendaConectada, visiveis, eventosColegas, colegas]);

  const eventosPorDia = useMemo(() => groupByDia(eventos), [eventos]);
  const diasComEvento = useDiasComEvento(eventosPorDia);

  const conectarAgenda = async () => {
    setConectandoAgenda(true);
    try {
      await conectarGoogleAgenda();
    } catch (e) {
      setConectandoAgenda(false);
      toast.error("Não foi possível conectar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  const atualizarAgenda = async () => {
    setSincronizando(true);
    try {
      await sincronizarAgenda();
      await queryClient.invalidateQueries({ queryKey: CHAVE_EVENTOS_AGENDA });
      toast.success("Agenda atualizada");
    } catch (e) {
      toast.error("Não foi possível atualizar a agenda", { description: getSafeErrorMessage(e, "Tente de novo.") });
    } finally {
      queryClient.invalidateQueries({ queryKey: CHAVE_STATUS_AGENDA });
      setSincronizando(false);
    }
  };

  const abrirEvento = (evento: PrazoEvento) => {
    // Reunião de colega é só para ver quando ele está ocupado.
    if (evento.colega) return;
    if (evento.camada === "reuniao") {
      const r = (reunioes ?? []).find((x) => x.id === evento.id);
      if (r) setReuniaoAberta(r);
      return;
    }
    if (evento.camada === "tarefa") {
      const t = (tarefas ?? []).find((x) => x.id === evento.id);
      if (t) setTarefaAberta(t);
      return;
    }
    if (evento.projetoId) navigate(`/projetos/${evento.projetoId}?disciplina=${evento.id}`);
  };

  const salvarTarefa = async (input: TarefaInput): Promise<string | null> => {
    try {
      if (!tarefaAberta) {
        const id = await criar.mutateAsync(input);
        toast.success("Tarefa criada.");
        setNovaNoDia(null);
        return id;
      }
      await atualizar.mutateAsync({ id: tarefaAberta.id, input });
      toast.success("Tarefa atualizada.");
      setTarefaAberta(null);
      return tarefaAberta.id;
    } catch {
      toast.error("Não deu para salvar a tarefa. Tente de novo.");
      return null;
    }
  };

  // Quadro curto do "+" de um dia: grava na primeira coluna (A fazer) com o prazo do dia.
  const etapaInicial = (etapas ?? []).find((e) => e.bucket === "a_fazer") ?? (etapas ?? [])[0];
  const criarNoDia = async (dia: Date, dados: NovaTarefaNoDiaDados): Promise<boolean> => {
    try {
      await criar.mutateAsync({
        titulo: dados.titulo,
        status: "a_fazer",
        etapa_id: etapaInicial?.id ?? null,
        prazo: format(dia, "yyyy-MM-dd"),
        hora_inicio: dados.horaInicio,
        hora_fim: dados.horaFim,
        responsaveis: dados.responsavelId ? [dados.responsavelId] : [],
        projeto_id: dados.projetoId,
      });
      toast.success(`Tarefa criada para ${format(dia, "d/MM")}.`);
      return true;
    } catch {
      toast.error("Não deu para criar a tarefa. Tente de novo.");
      return false;
    }
  };

  const renderNovoNoDia = canEdit
    ? (dia: Date, fechar: () => void) => (
        <NovoNoDia
          podeReuniao={agendaConectada && !statusAgenda?.reconectar}
          onReuniao={() => {
            abrirNovaReuniao(dia);
            fechar();
          }}
        >
          <NovaTarefaNoDia
            rotuloDia={formatDiaMesLongo(dia)}
            rotuloPrazo={formatDiaMesAnoCurto(dia)}
            pessoas={pessoas ?? []}
            projetos={projetos ?? []}
            minhaPessoaId={minhaPessoaId}
            podeEscolherResponsavel={podeEscolherResponsavel}
            onCriar={(dados) => criarNoDia(dia, dados)}
            onMaisCampos={(titulo) => {
              setNovaNoDia({ prazo: format(dia, "yyyy-MM-dd"), titulo });
              fechar();
            }}
            onFechar={fechar}
          />
        </NovoNoDia>
      )
    : undefined;

  const equipe = (compacto: boolean) => (
    <AgendasEquipe
      compacto={compacto}
      disponiveis={colegasDisponiveis}
      selecionados={colegas}
      onAdicionar={(c) =>
        salvarColegas([...colegas, { usuarioId: c.usuarioId, nome: c.nome, cor: proximaCor(colegas), visivel: true }])
      }
      onRemover={(id) => salvarColegas(colegas.filter((c) => c.usuarioId !== id))}
      onToggle={(id, visivel) => salvarColegas(colegas.map((c) => (c.usuarioId === id ? { ...c, visivel } : c)))}
    />
  );

  const navegacao = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => step(-1)} aria-label="Anterior">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium min-w-[150px] text-center capitalize">{labelPeriodo(view, cursor)}</span>
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => step(1)} aria-label="Próximo">
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" className="ml-1 h-9 text-sm" onClick={goHoje}>
          Hoje
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Google Agenda: conectar fica sempre à mão; conectado, vira "nova reunião" e "atualizar". */}
        {statusAgenda && (!agendaConectada || statusAgenda.reconectar) && (
          <Button variant="outline" size="sm" className="h-9" onClick={conectarAgenda} loading={conectandoAgenda}>
            <Video className="h-4 w-4" />
            {statusAgenda.reconectar ? "Reconectar Google Agenda" : "Conectar Google Agenda"}
          </Button>
        )}
        {agendaConectada && !statusAgenda?.reconectar && (
          <Button variant="brand" size="sm" className="h-9" onClick={() => abrirNovaReuniao(cursor)}>
            <Plus className="h-4 w-4" />
            Nova reunião
          </Button>
        )}
        {agendaConectada && !statusAgenda?.reconectar && (
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={atualizarAgenda}
            loading={sincronizando}
            aria-label="Atualizar reuniões do Google Agenda"
            title="Atualizar reuniões do Google Agenda"
          >
            {/* Carregando, só a marca gira: o ícone de atualizar some. */}
            {!sincronizando && <RefreshCw className="h-4 w-4" />}
          </Button>
        )}

        {/* Só Mês e Semana. Em 390px o grid de 7 colunas é ilegível: no celular a lista
            (AgendaView) entra sozinha e o seletor some. */}
        {!isMobile && (
          <ViewSwitcher
            options={(["mes", "semana"] as CalendarioView[]).map((v) => ({ value: v, label: VIEW_LABEL[v] }))}
            value={view}
            onChange={setView}
            ariaLabel="Modo do calendário"
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Navegação do calendário: na barra de filtros da página quando há onde pôr, em vez de
          uma segunda linha de controles acima da agenda (auditoria de espaço, 2026-11). */}
      {toolbarSlot ? createPortal(navegacao, toolbarSlot) : navegacao}

      <div className="flex min-h-[480px] flex-1 gap-4 overflow-hidden rounded-lg border bg-white">
        <CalendarioSidebar
          selecionado={cursor}
          diasComEvento={diasComEvento}
          onSelectDate={setCursor}
          camadas={camadas}
          visiveis={visiveis}
          onToggleCamada={toggle}
          equipe={equipe(false)}
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {isMobile && equipe(true)}
          <CalendarioLegenda camadas={camadas} />
          {view === "mes" && (
            <div className="min-h-[420px] flex-1">
              <MesView
                cursor={cursor}
                eventosPorDia={eventosPorDia}
                onEventoClick={abrirEvento}
                renderNovoNoDia={renderNovoNoDia}
              />
            </div>
          )}
          {view === "semana" && (
            <div className="min-h-[420px] flex-1">
              <SemanaView cursor={cursor} eventosPorDia={eventosPorDia} onEventoClick={abrirEvento} />
            </div>
          )}
          {view === "agenda" && (
            <AgendaView
              cursor={cursor}
              eventos={eventos}
              onEventoClick={abrirEvento}
              renderNovoNoDia={renderNovoNoDia}
            />
          )}
        </div>
      </div>

      <ReuniaoDialog
        open={!!reuniaoAberta}
        onOpenChange={(open) => !open && setReuniaoAberta(null)}
        reuniao={reuniaoAberta === "nova" ? null : reuniaoAberta}
        diaInicial={diaReuniao ?? format(cursor, "yyyy-MM-dd")}
        avisoPadrao={statusAgenda?.lembreteMinutos ?? null}
        agendas={agendasDaConta ?? []}
      />

      <TarefaDialog
        open={!!tarefaAberta || !!novaNoDia}
        onOpenChange={(open) => {
          if (open) return;
          setTarefaAberta(null);
          setNovaNoDia(null);
        }}
        tarefa={tarefaAberta}
        defaultPrazo={novaNoDia?.prazo}
        defaultTitulo={novaNoDia?.titulo}
        defaultEtapaId={etapaInicial?.id}
        podeEscolherResponsavel={podeEscolherResponsavel}
        pessoas={pessoas ?? []}
        projetos={projetos ?? []}
        etapas={etapas ?? []}
        defaultResponsavelId={minhaPessoaId}
        autorNome={(pessoas ?? []).find((p) => p.id === minhaPessoaId)?.nome ?? "Eu"}
        onSave={salvarTarefa}
        saving={atualizar.isPending || criar.isPending}
        readOnly={!canEdit}
      />
    </div>
  );
}
