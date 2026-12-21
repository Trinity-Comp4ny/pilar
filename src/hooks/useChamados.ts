import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Chamados de suporte (feature_suggestions) e a conversa de cada um. Quem vê o quê é
 * decidido pelo RLS: o autor vê os próprios chamados e as mensagens públicas; o ultra
 * admin com MFA vê tudo. A escrita de mensagem só existe pela RPC chamado_responder.
 */

type Visibilidade = "publica" | "interna";

type AnexoChamado = { path: string };

/** A URL assinada do anexo vale o bastante para abrir, não para guardar. */
export const ANEXO_URL_TTL_S = 300;

const COLUNAS_CHAMADO =
  "id, protocolo, categoria, tipo, titulo, descricao, status_atendimento, print_path, created_at, ultima_interacao_em, resolvido_em";

export type Chamado = Pick<
  Tables<"feature_suggestions">,
  | "id"
  | "protocolo"
  | "categoria"
  | "tipo"
  | "titulo"
  | "descricao"
  | "status_atendimento"
  | "print_path"
  | "created_at"
  | "ultima_interacao_em"
  | "resolvido_em"
>;

export type MensagemChamado = Pick<
  Tables<"feature_suggestion_mensagens">,
  "id" | "autor_id" | "tipo_autor" | "conteudo" | "visibilidade" | "anexos" | "created_at"
>;

const CHAMADOS_KEY = ["chamados"] as const;
const mensagensKey = (chamadoId: string | null) => [...CHAMADOS_KEY, "mensagens", chamadoId] as const;

export function useMeusChamados() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...CHAMADOS_KEY, "meus", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Chamado[]> => {
      // O filtro por autor importa para o ultra admin, que o RLS deixa ver todos.
      const { data, error } = await supabase
        .from("feature_suggestions")
        .select(COLUNAS_CHAMADO)
        .eq("created_by", user!.id)
        .order("ultima_interacao_em", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useMensagensChamado(chamadoId: string | null) {
  return useQuery({
    queryKey: mensagensKey(chamadoId),
    enabled: !!chamadoId,
    queryFn: async (): Promise<MensagemChamado[]> => {
      const { data, error } = await supabase
        .from("feature_suggestion_mensagens")
        .select("id, autor_id, tipo_autor, conteudo, visibilidade, anexos, created_at")
        .eq("chamado_id", chamadoId!)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export type EventoChamado = Pick<
  Tables<"feature_suggestion_eventos">,
  "id" | "tipo" | "de" | "para" | "reabertura" | "tipo_autor" | "created_at"
>;

/** O RLS entrega ao autor só as mudanças de status; a equipe Pilar recebe também responsável e prioridade. */
export function useEventosChamado(chamadoId: string | null) {
  return useQuery({
    queryKey: [...CHAMADOS_KEY, "eventos", chamadoId],
    enabled: !!chamadoId,
    queryFn: async (): Promise<EventoChamado[]> => {
      const { data, error } = await supabase
        .from("feature_suggestion_eventos")
        .select("id, tipo, de, para, reabertura, tipo_autor, created_at")
        .eq("chamado_id", chamadoId!)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export type ReaberturaChamado = { chamado_id: string };

/** Reaberturas de todos os chamados, para o indicador do Ultra Admin (o RLS entrega só à equipe Pilar). */
export function useReaberturasChamados(enabled: boolean) {
  return useQuery({
    queryKey: [...CHAMADOS_KEY, "reaberturas"],
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<ReaberturaChamado[]> => {
      const { data, error } = await supabase
        .from("feature_suggestion_eventos")
        .select("chamado_id")
        .eq("reabertura", true)
        .limit(5000);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export const MAX_ANEXOS_RESPOSTA = 5;
const TIPOS_ANEXO: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_BYTES_ANEXO = 5 * 1024 * 1024;

/** Sobe a imagem na pasta de quem envia (a RPC exige `<uid>/<id>.png|jpg|webp`) e devolve o path. */
export async function enviarAnexoChamado(userId: string, arquivo: File): Promise<AnexoChamado> {
  const extensao = TIPOS_ANEXO[arquivo.type];
  if (!extensao) throw new Error("Use uma imagem PNG, JPG ou WebP.");
  if (arquivo.size > MAX_BYTES_ANEXO) throw new Error("A imagem passa de 5 MB.");
  const path = `${userId}/${crypto.randomUUID()}.${extensao}`;
  const { error } = await supabase.storage
    .from("feedback-prints")
    .upload(path, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) throw error;
  return { path };
}

export type NovaMensagem = {
  chamadoId: string;
  conteudo: string;
  visibilidade?: Visibilidade;
  anexos?: AnexoChamado[];
  /** Gere uma por rascunho (crypto.randomUUID) e reuse no retry. */
  clientMsgId: string;
};

export function useResponderChamado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (m: NovaMensagem): Promise<string> => {
      const { data, error } = await supabase.rpc("chamado_responder", {
        p_chamado_id: m.chamadoId,
        p_conteudo: m.conteudo,
        p_visibilidade: m.visibilidade ?? "publica",
        p_anexos: m.anexos ?? [],
        p_client_msg_id: m.clientMsgId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CHAMADOS_KEY });
    },
  });
}

export type MudancaAtendimento = Pick<
  TablesUpdate<"feature_suggestions">,
  "status_atendimento" | "prioridade" | "responsavel_id" | "categoria"
>;

/** Triagem do ultra admin: o RLS recusa o UPDATE de qualquer outro papel. */
export function useAtualizarAtendimento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, mudanca }: { id: string; mudanca: MudancaAtendimento }) => {
      // .select().single(): UPDATE barrado pelo RLS não dá erro, só não devolve linha.
      const { error } = await supabase.from("feature_suggestions").update(mudanca).eq("id", id).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CHAMADOS_KEY });
    },
  });
}

export async function urlAnexoChamado(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from("feedback-prints").createSignedUrl(path, ANEXO_URL_TTL_S);
  if (error) throw error;
  return data.signedUrl;
}
