import { useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  dadosDaInscricao,
  inscricaoAtual,
  inscrever,
  permissaoAtual,
  rotuloAparelho,
  suportePush,
  type SuportePush,
} from "@/lib/push";

const ESTADO_KEY = ["push-estado"];
const APARELHOS_KEY = ["push-aparelhos"];

export interface EstadoPush {
  suporte: SuportePush;
  permissao: NotificationPermission;
  /** Endpoint deste navegador, se inscrito no serviço de push. */
  endpoint: string | null;
  /** Este navegador está inscrito E gravado para a conta logada. */
  ativo: boolean;
}

export interface AparelhoPush {
  id: string;
  endpoint: string;
  aparelho: string | null;
  created_at: string;
  ultimo_envio: string | null;
}

async function lerEstado(): Promise<EstadoPush> {
  const suporte = suportePush();
  if (suporte !== "suportado") return { suporte, permissao: permissaoAtual(), endpoint: null, ativo: false };
  const sub = await inscricaoAtual();
  if (!sub) return { suporte, permissao: permissaoAtual(), endpoint: null, ativo: false };
  // A RLS só mostra a linha se o aparelho for desta conta (outra conta pode ter ativado neste navegador).
  const { data, error } = await supabase
    .from("push_inscricoes")
    .select("id")
    .eq("endpoint", sub.endpoint)
    .maybeSingle();
  if (error) throw error;
  return { suporte, permissao: permissaoAtual(), endpoint: sub.endpoint, ativo: !!data };
}

/** Estado da notificação do sistema neste navegador. */
export function usePushEstado() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...ESTADO_KEY, user?.id],
    queryFn: lerEstado,
    enabled: !!user?.id,
    staleTime: 1000 * 60,
  });
}

/** Aparelhos da conta que recebem notificação do sistema. */
export function usePushAparelhos() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...APARELHOS_KEY, user?.id],
    queryFn: async (): Promise<AparelhoPush[]> => {
      const { data, error } = await supabase
        .from("push_inscricoes")
        .select("id, endpoint, aparelho, created_at, ultimo_envio")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user?.id,
    staleTime: 1000 * 60,
  });
}

function useInvalidarPush() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ESTADO_KEY });
    queryClient.invalidateQueries({ queryKey: APARELHOS_KEY });
  }, [queryClient]);
}

async function gravarAparelho(
  userId: string,
  empresaId: string,
  sub: { endpoint: string; p256dh: string; auth: string }
) {
  // INSERT simples: o gatilho do banco tira a linha anterior do mesmo navegador,
  // inclusive de outra conta (computador compartilhado).
  const { error } = await supabase.from("push_inscricoes").insert({
    user_id: userId,
    empresa_id: empresaId,
    endpoint: sub.endpoint,
    p256dh: sub.p256dh,
    auth: sub.auth,
    aparelho: rotuloAparelho(navigator.userAgent, navigator.maxTouchPoints ?? 0),
  });
  if (error) throw error;
}

/** Pede a permissão do navegador e passa a receber notificação do sistema neste aparelho. */
export function useAtivarPush() {
  const { user, profile } = useAuth();
  const invalidar = useInvalidarPush();
  return useMutation({
    mutationFn: async () => {
      if (!user?.id || !profile?.empresa_id) throw new Error("Sessão sem empresa definida.");
      const sub = await inscrever();
      await gravarAparelho(user.id, profile.empresa_id, sub);
    },
    onSettled: invalidar,
  });
}

/** Para de enviar a um aparelho. Se for este navegador, cancela também a inscrição local. */
export function useRemoverAparelhoPush() {
  const invalidar = useInvalidarPush();
  return useMutation({
    mutationFn: async (aparelho: { id?: string; endpoint: string }) => {
      const consulta = supabase.from("push_inscricoes").delete();
      const { error } = aparelho.id
        ? await consulta.eq("id", aparelho.id)
        : await consulta.eq("endpoint", aparelho.endpoint);
      if (error) throw error;
      const sub = await inscricaoAtual();
      if (sub && sub.endpoint === aparelho.endpoint) await sub.unsubscribe();
    },
    onSettled: invalidar,
  });
}

/**
 * Conversa com o service worker, montado uma vez no Layout:
 *   push-abrir            clique na notificação com o Pilar aberto: navega sem recarregar.
 *   push-inscricao-mudou  o navegador trocou a chave: regrava se este aparelho estava ativo.
 */
export function usePushMensagensSW() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const invalidar = useInvalidarPush();

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const aoReceber = async (ev: MessageEvent) => {
      const msg = ev.data as { tipo?: string; url?: string } | null;
      if (
        msg?.tipo === "push-abrir" &&
        typeof msg.url === "string" &&
        msg.url.startsWith("/") &&
        !msg.url.startsWith("//")
      ) {
        navigate(msg.url);
        return;
      }
      if (msg?.tipo === "push-inscricao-mudou" && user?.id && profile?.empresa_id && permissaoAtual() === "granted") {
        try {
          const sub = await inscricaoAtual();
          if (sub) await gravarAparelho(user.id, profile.empresa_id, dadosDaInscricao(sub));
        } catch {
          // Sem a nova inscrição, o aparelho só para de receber; Configurações mostra desativado.
        }
        invalidar();
      }
    };
    navigator.serviceWorker.addEventListener("message", aoReceber);
    return () => navigator.serviceWorker.removeEventListener("message", aoReceber);
  }, [navigate, user?.id, profile?.empresa_id, invalidar]);
}
