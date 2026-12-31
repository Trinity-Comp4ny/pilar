import { differenceInCalendarDays, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type {
  AgenteMeta,
  ArquivoDaMensagem,
  ChatMessage,
  DraftCampos,
  Entidade,
  PedidoLocal,
  RespostaLocal,
} from "./chatTipos";

export type Conversa = { id: string; titulo: string | null; fixada_em: string | null; ultima_mensagem_em: string };
export type GrupoDeConversas = { rotulo: string; conversas: Conversa[] };

export const SEM_TITULO = "Conversa sem nome";

const FAIXAS: { rotulo: string; ate: number }[] = [
  { rotulo: "Hoje", ate: 0 },
  { rotulo: "Ontem", ate: 1 },
  { rotulo: "Últimos 7 dias", ate: 7 },
  { rotulo: "Últimos 30 dias", ate: 30 },
  { rotulo: "Mais antigas", ate: Infinity },
];

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Fixadas primeiro, depois por data da última mensagem. Grupo vazio não aparece. */
export function agrupar(conversas: Conversa[], busca = "", hoje = new Date()): GrupoDeConversas[] {
  const alvo = semAcento(busca.trim());
  const visiveis = conversas.filter((c) => semAcento(c.titulo ?? SEM_TITULO).includes(alvo));
  const soltas = visiveis.filter((c) => !c.fixada_em);
  const faixaDe = (c: Conversa) => {
    const dias = differenceInCalendarDays(hoje, parseISO(c.ultima_mensagem_em));
    return FAIXAS.find((f) => dias <= f.ate)!.rotulo;
  };
  return [
    { rotulo: "Fixadas", conversas: visiveis.filter((c) => c.fixada_em) },
    ...FAIXAS.map(({ rotulo }) => ({ rotulo, conversas: soltas.filter((c) => faixaDe(c) === rotulo) })),
  ].filter((g) => g.conversas.length > 0);
}

type Meta = Partial<AgenteMeta> & {
  draft_run_id?: string;
  acao_run_id?: string;
  cadastro_run_id?: string;
  operacao?: string;
  entity_type?: Entidade;
  avaliacao?: "sim" | "nao";
  arquivo?: ArquivoDaMensagem;
  lido_de?: string;
};
type Linha = { id: string; role: string; content: string; meta: Json | null };
type Run = { id: string; status: string; result: Json | null; entity_id: string | null };

/** Linha gravada → mensagem na tela. O card lê a situação atual do pedido, e não a de quando foi feito. */
export function paraMensagem(linha: Linha, runs: Map<string, Run>): ChatMessage {
  const meta = (linha.meta ?? {}) as Meta;
  const base: ChatMessage = {
    id: linha.id,
    mensagemId: linha.id,
    role: linha.role === "user" ? "user" : "assistant",
    content: linha.content,
    ...(meta.agente &&
      meta.agente_label && {
        agentes: [{ agente: meta.agente, agente_label: meta.agente_label, motivo: meta.motivo, fontes: meta.fontes }],
      }),
    ...(meta.avaliacao && { avaliacao: meta.avaliacao }),
    ...(meta.arquivo && { arquivo: meta.arquivo }),
    ...(meta.lido_de && { lidoDe: meta.lido_de }),
  };
  if (meta.cadastro_run_id) return { ...base, content: "", cadastroRunId: meta.cadastro_run_id };

  const run = runs.get(meta.draft_run_id ?? meta.acao_run_id ?? "");
  if (!run) return base;
  const feito = run.status === "executed";
  const cancelado = run.status === "rejected" || run.status === "failed";
  if (meta.draft_run_id && meta.entity_type) {
    return {
      ...base,
      content: "",
      draft: {
        runId: run.id,
        entidade: meta.entity_type,
        campos: (run.result ?? {}) as DraftCampos,
        custoCreditos: 1,
        status: feito ? "criado" : cancelado ? "cancelado" : "pendente",
        entityId: run.entity_id ?? undefined,
        ...(cancelado && run.entity_id && { desfeito: true }),
      },
    };
  }
  if (meta.acao_run_id && meta.operacao) {
    return {
      ...base,
      content: "",
      acao: {
        operacao: meta.operacao,
        runId: run.id,
        custoCreditos: 1,
        status: feito ? "feito" : cancelado ? "cancelado" : "pendente",
      },
    };
  }
  return base;
}

/** Mensagens de uma conversa, da mais antiga para a mais nova (as 200 últimas). */
export async function carregarConversa(sessionId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, role, content, meta")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  const linhas = (data ?? []).reverse();

  const ids = linhas.flatMap((l) => {
    const m = (l.meta ?? {}) as Meta;
    return m.draft_run_id ?? m.acao_run_id ?? [];
  });
  const runs = new Map<string, Run>();
  if (ids.length > 0) {
    const r = await supabase.from("agent_runs").select("id, status, result, entity_id").in("id", ids);
    if (r.error) throw r.error;
    for (const run of r.data ?? []) runs.set(run.id, run);
  }
  return linhas.map((l) => paraMensagem(l, runs));
}

/** Guarda o voto (e o motivo, se houver) junto da resposta. */
export async function gravarVoto(mensagemId: string, voto: { avaliacao: "sim" | "nao" | null; motivo_voto?: string }) {
  const { data, error } = await supabase.from("chat_messages").select("meta").eq("id", mensagemId).maybeSingle();
  if (error) throw error;
  if (!data) return;
  const { error: erroGravar } = await supabase
    .from("chat_messages")
    .update({ meta: { ...((data.meta ?? {}) as Record<string, Json>), ...voto } })
    .eq("id", mensagemId);
  if (erroGravar) throw erroGravar;
}

/** Tira a última pergunta e o que veio depois dela: "responder de novo" grava as duas outra vez. */
export async function apagarUltimoTurno(sessionId: string) {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("created_at")
    .eq("session_id", sessionId)
    .eq("role", "user")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return;
  const { error: erroApagar } = await supabase
    .from("chat_messages")
    .delete()
    .eq("session_id", sessionId)
    .gte("created_at", data.created_at);
  if (erroApagar) throw erroApagar;
}

/** Guarda uma troca resolvida na tela. Só o texto e o nome do arquivo: o conteúdo não é guardado. */
export async function gravarTurno(
  sessionId: string | undefined,
  pedido: PedidoLocal,
  resposta: RespostaLocal
): Promise<{ sessionId: string; mensagemId: string }> {
  let sessao = sessionId;
  if (!sessao) {
    const [{ data: auth }, { data: empresa }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.rpc("get_user_empresa_id"),
    ]);
    if (!auth.user || !empresa) throw new Error("Sessão expirada. Entre de novo.");
    const { data, error } = await supabase
      .from("chat_sessions")
      .insert({
        empresa_id: empresa,
        user_id: auth.user.id,
        titulo: (pedido.arquivo?.nome ?? pedido.content).slice(0, 60),
      })
      .select("id")
      .single();
    if (error) throw error;
    sessao = data.id;
  }
  // Uma de cada vez: a ordem da conversa é a hora em que o banco gravou.
  const gravar = async (role: "user" | "assistant", content: string, meta: Json) => {
    const { data, error } = await supabase
      .from("chat_messages")
      .insert({ session_id: sessao, role, content, meta })
      .select("id")
      .single();
    if (error) throw error;
    return data.id;
  };
  await gravar("user", pedido.content, pedido.arquivo ? { arquivo: pedido.arquivo } : {});
  const agente = resposta.agentes?.[0];
  const mensagemId = await gravar("assistant", resposta.content, {
    ...(agente && { agente: agente.agente, agente_label: agente.agente_label }),
    ...(resposta.lidoDe && { lido_de: resposta.lidoDe }),
  });
  return { sessionId: sessao, mensagemId };
}
