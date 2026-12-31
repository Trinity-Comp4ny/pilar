import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { otimista, semOItem } from "@/lib/otimista";
import type { Conversa } from "./conversas";

export const CONVERSAS_KEY = ["chat-conversas"] as const;

/** Conversas da própria pessoa: a RLS só entrega as dela. */
export function useConversas() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...CONVERSAS_KEY, user?.id],
    enabled: !!user?.id,
    queryFn: async (): Promise<Conversa[]> => {
      const { data, error } = await supabase
        .from("chat_sessions")
        .select("id, titulo, fixada_em, ultima_mensagem_em")
        .order("ultima_mensagem_em", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });
}

type Mudanca = { id: string; titulo?: string; fixada_em?: string | null };

/** Renomear ou fixar. */
export function useMudarConversa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...campos }: Mudanca) => {
      const { error } = await supabase.from("chat_sessions").update(campos).eq("id", id);
      if (error) throw error;
    },
    ...otimista<Mudanca, Conversa>(
      qc,
      CONVERSAS_KEY,
      (c, { id, ...campos }) => (c.id === id ? { ...c, ...campos } : c),
      "Não foi possível alterar a conversa"
    ),
    onSuccess: () => qc.invalidateQueries({ queryKey: CONVERSAS_KEY }),
  });
}

export function useApagarConversa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("chat_sessions").delete().eq("id", id);
      if (error) throw error;
    },
    ...otimista<string>(qc, CONVERSAS_KEY, semOItem, "Não foi possível apagar a conversa"),
    onSuccess: () => qc.invalidateQueries({ queryKey: CONVERSAS_KEY }),
  });
}
