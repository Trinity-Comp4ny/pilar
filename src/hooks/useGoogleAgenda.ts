import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AgendaDaConta, CompartilhamentoAgenda, EventoAgenda } from "@/lib/googleAgenda";

export interface StatusAgenda {
  conectado: boolean;
  email: string | null;
  conectadoEm: string | null;
  sincronizadoEm: string | null;
  /** O Google recusou o acesso: a pessoa precisa conectar de novo. */
  reconectar: boolean;
  /** Aviso padrão em minutos antes; null = não avisar. */
  lembreteMinutos: number | null;
  /** Quem da empresa vê a minha agenda. */
  compartilhamento: CompartilhamentoAgenda;
}

export const CHAVE_STATUS_AGENDA = ["google-agenda-status"] as const;
export const CHAVE_EVENTOS_AGENDA = ["google-agenda-eventos"] as const;
export const CHAVE_AGENDAS_DA_CONTA = ["google-agenda-calendarios"] as const;

/** Agendas da conta Google da pessoa (principal primeiro), com a escolha do que aparece. */
export function useAgendasDaConta(habilitado: boolean) {
  return useQuery({
    queryKey: CHAVE_AGENDAS_DA_CONTA,
    queryFn: async (): Promise<AgendaDaConta[]> => {
      const { data, error } = await supabase
        .from("google_agenda_calendarios")
        .select("id, calendario_id, nome, cor, principal, pode_editar, visivel")
        .order("principal", { ascending: false })
        .order("nome", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: habilitado,
    staleTime: 5 * 60 * 1000,
  });
}

/** A pessoa logada tem o Google Agenda conectado? (SPEC 164). */
export function useStatusAgenda() {
  return useQuery({
    queryKey: CHAVE_STATUS_AGENDA,
    queryFn: async (): Promise<StatusAgenda> => {
      const { data, error } = await supabase.rpc("get_google_agenda_status");
      if (error) throw error;
      const linha = data?.[0];
      return {
        conectado: !!linha?.conectado,
        email: linha?.google_email ?? null,
        conectadoEm: linha?.conectado_em ?? null,
        sincronizadoEm: linha?.sincronizado_em ?? null,
        reconectar: linha?.erro === "reconectar",
        compartilhamento: (linha?.compartilhamento as CompartilhamentoAgenda | undefined) ?? "ocupado",
        lembreteMinutos:
          linha?.lembrete_minutos === undefined || linha.lembrete_minutos === null
            ? 10
            : linha.lembrete_minutos < 0
              ? null
              : linha.lembrete_minutos,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
}

/** Reuniões copiadas do Google da própria pessoa (a RLS só devolve as dela). */
export function useEventosAgenda(habilitado: boolean) {
  return useQuery({
    queryKey: CHAVE_EVENTOS_AGENDA,
    queryFn: async (): Promise<EventoAgenda[]> => {
      const { data, error } = await supabase
        .from("agenda_eventos_google")
        .select(
          "id, calendario_id, titulo, inicio, fim, dia_inteiro, local, descricao, convidados, link_reuniao, link_google, pode_editar, lembrete_minutos"
        )
        .order("inicio", { ascending: true })
        .limit(1000);
      if (error) throw error;
      return data ?? [];
    },
    enabled: habilitado,
    staleTime: 60 * 1000,
    // O cron ressincroniza de 10 em 10 min; a tela aberta acompanha.
    refetchInterval: 5 * 60 * 1000,
  });
}

export const CHAVE_COLEGAS_AGENDA = ["google-agenda-colegas"] as const;

export interface ColegaAgenda {
  usuarioId: string;
  nome: string;
  /** O que o colega deixa a empresa ver: só o horário ("ocupado") ou também o título. */
  compartilhamento: Exclude<CompartilhamentoAgenda, "ninguem">;
}

/** Colegas da empresa que deixam a agenda visível (o banco já escopa pela empresa). */
export function useAgendasColegas() {
  return useQuery({
    queryKey: CHAVE_COLEGAS_AGENDA,
    queryFn: async (): Promise<ColegaAgenda[]> => {
      const { data, error } = await supabase.rpc("listar_agendas_colegas");
      if (error) throw error;
      return (data ?? []).map((c) => ({
        usuarioId: c.usuario_id,
        nome: c.nome,
        compartilhamento: c.compartilhamento === "detalhes" ? "detalhes" : "ocupado",
      }));
    },
    staleTime: 5 * 60 * 1000,
  });
}

export interface EventoColega {
  id: string;
  usuarioId: string;
  titulo: string;
  inicio: string;
  fim: string;
  diaInteiro: boolean;
}

/** Reuniões dos colegas escolhidos, numa janela (máx. 62 dias). Título já vem mascarado quando "ocupado". */
export function useEventosColegas(usuarioIds: string[], inicio: string, fim: string) {
  return useQuery({
    queryKey: [...CHAVE_COLEGAS_AGENDA, "eventos", [...usuarioIds].sort().join(","), inicio, fim],
    enabled: usuarioIds.length > 0,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    queryFn: async (): Promise<EventoColega[]> => {
      const { data, error } = await supabase.rpc("eventos_agenda_colegas", {
        p_usuario_ids: usuarioIds,
        p_inicio: inicio,
        p_fim: fim,
      });
      if (error) throw error;
      return (data ?? []).map((e) => ({
        id: e.id,
        usuarioId: e.usuario_id,
        titulo: e.titulo,
        inicio: e.inicio,
        fim: e.fim,
        diaInteiro: e.dia_inteiro,
      }));
    },
  });
}
