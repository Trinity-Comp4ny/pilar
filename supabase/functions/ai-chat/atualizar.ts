// Atualização genérica de registro existente e a resposta honesta de "ainda não faço isso".
// O modelo só PROPÕE (tipo, alvo, campo, valor) dentro da lista CAMPOS; quem grava é o app,
// sob RLS, depois da confirmação no card.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callGeminiStructured, modeloEmUso, releaseAtual } from "../_shared/ai-client.ts";
import { z } from "../_shared/schemas.ts";
import { comContexto } from "./contexto.ts";
import { recordAndSaldo, respondFinal } from "./resposta.ts";
import {
  STATUS_PROJETO_ATIVO,
  ehStatusProjetoAtivo,
  escritaProjetoStaging,
} from "../_shared/projeto-status-agentes.ts";
import { FEATURE_KEY } from "./schemas.ts";

/** Campo → valores aceitos (null = data AAAA-MM-DD). Espelhado em src/pages/chat/atualizacoes.ts. */
export const CAMPOS: Record<string, Record<string, readonly string[] | null>> = {
  disciplina: { status: ["Não Iniciado", "Em Andamento", "Concluído", "Pendente", "Pausada"], data_fim: null },
  tarefa: { status: ["a_fazer", "fazendo", "concluida"], prazo: null, prioridade: ["alta", "media", "baixa"] },
  projeto: { status: STATUS_PROJETO_ATIVO, prioridade: ["Alta", "Media", "Baixa"], data_previsao: null },
};

export const PropostaSchema = z.object({
  suportado: z.boolean(),
  entidade: z.string().max(30).nullish(),
  alvo_nome: z.string().max(200).nullish(),
  projeto_nome: z.string().max(200).nullish(),
  campo: z.string().max(30).nullish(),
  valor: z.string().max(40).nullish(),
});

export const ATUALIZAR_PROMPT = `O usuário quer ALTERAR um registro que já existe. Extraia o que mudar.
Só existem estas opções (entidade: campo = valores):
${Object.entries(CAMPOS)
  .flatMap(([e, c]) =>
    Object.entries(c).map(([campo, v]) => `- ${e}: ${campo} = ${v ? v.join(" | ") : "data AAAA-MM-DD"}`)
  )
  .join("\n")}
Use a CONVERSA para resolver referências ("ela", "essa disciplina", "foi concluída"): preencha alvo_nome e
projeto_nome com os nomes citados antes, inclusive pelo assistente. "data_fim" é o prazo da disciplina e
"data_previsao" o prazo do projeto. Se não souber o valor (ex.: "adia a tarefa"), deixe valor null.
Para status de projeto, copie em alvo_nome o código PRJ exato ou o nome completo; não invente identificadores.
Se o pedido não couber nas opções (outro tipo de registro ou outro campo), responda suportado=false.
Responda APENAS em JSON: {"suportado": bool, "entidade": "...", "alvo_nome": "...", "projeto_nome": "...", "campo": "...", "valor": "..."}`;

export type Proposta = {
  entidade: string;
  campo: string;
  valor: string | null;
  alvo_nome: string;
  projeto_nome: string;
};

/** Aceita só o que está em CAMPOS; valor fora da lista vira "a escolher no card". */
export function validarProposta(p: z.infer<typeof PropostaSchema>): Proposta | null {
  const campos = p.suportado && p.entidade ? CAMPOS[p.entidade] : undefined;
  if (!campos || !p.campo || !(p.campo in campos)) return null;
  const aceitos = campos[p.campo];
  const valor = p.valor ?? "";
  const valido = aceitos ? aceitos.includes(valor) : /^\d{4}-\d{2}-\d{2}$/.test(valor);
  return {
    entidade: p.entidade as string,
    campo: p.campo,
    valor: valido ? valor : null,
    alvo_nome: p.alvo_nome ?? "",
    projeto_nome: p.projeto_nome ?? "",
  };
}

export const AVISO_INDISPONIVEL =
  "Isso eu ainda não consigo fazer por aqui. Se for importante para você, envie como sugestão que a equipe da Pilar recebe.";

type Turno = {
  db: SupabaseClient;
  admin: SupabaseClient;
  req: Request;
  wantsStream: boolean;
  sessionId: string;
  userId: string;
  empresaId: string;
  message: string;
  agente: string;
  label: string;
  motivo: string;
  tokens: { in: number; out: number; calls: number };
};

export async function responderIndisponivel(t: Turno): Promise<Response> {
  await t.db.from("chat_messages").insert({
    session_id: t.sessionId,
    role: "assistant",
    content: AVISO_INDISPONIVEL,
    meta: { agente: t.agente, agente_label: t.label, motivo: t.motivo, model: modeloEmUso(FEATURE_KEY) },
  });
  const saldo = await recordAndSaldo(
    t.admin,
    t.empresaId,
    t.userId,
    undefined,
    t.tokens.in,
    t.tokens.out,
    t.tokens.calls
  );
  return respondFinal(
    {
      sessionId: t.sessionId,
      tipo: "resposta",
      resposta: AVISO_INDISPONIVEL,
      sugerir: t.message,
      agentes: [{ agente: t.agente, agente_label: t.label }],
      saldo,
    },
    t.req,
    t.wantsStream
  );
}

export async function processarAtualizacao(t: Turno & { historico: string; focoProjeto: string }): Promise<Response> {
  const extr = await callGeminiStructured(
    {
      systemPrompt: ATUALIZAR_PROMPT,
      userMessage: comContexto(t.historico, t.message, "Extraia a alteração pedida." + t.focoProjeto),
      empresaId: t.empresaId,
      tipo: FEATURE_KEY,
      conversationId: t.sessionId,
    },
    PropostaSchema
  );
  const tokens = {
    in: t.tokens.in + extr.tokensEntrada,
    out: t.tokens.out + extr.tokensSaida,
    calls: t.tokens.calls + extr.attempts,
  };
  const proposta = validarProposta(extr.data);
  if (!proposta) return responderIndisponivel({ ...t, tokens });

  if (proposta.entidade === "projeto" && proposta.campo === "status") {
    if (!escritaProjetoStaging(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("MCP_PROJETOS_WRITE_ENABLED")))
      return responderIndisponivel({ ...t, tokens });
    return prepararStatusNoChat(t, proposta, tokens);
  }

  const { data: run, error } = await t.db
    .from("agent_runs")
    .insert({
      empresa_id: t.empresaId,
      agent_type: "acao",
      status: "pending_review",
      entity_type: "atualizar",
      input: { message: t.message },
      result: { acao: "atualizar", ...proposta },
      model: modeloEmUso(FEATURE_KEY),
      release: releaseAtual(),
      tokens_input: tokens.in,
      tokens_output: tokens.out,
      created_by: t.userId,
    })
    .select("id")
    .single();
  if (error || !run) throw new Error("Falha ao preparar a alteração");

  // O texto fica no histórico: é o que permite "agora muda o prazo dela" no turno seguinte.
  const alvo = [proposta.alvo_nome, proposta.projeto_nome].filter(Boolean).join(", projeto ");
  await t.db.from("chat_messages").insert({
    session_id: t.sessionId,
    role: "assistant",
    content: `Preparei para confirmar: ${proposta.entidade} ${alvo} (${proposta.campo}: ${proposta.valor ?? "a escolher"}).`,
    meta: {
      agente: t.agente,
      agente_label: t.label,
      model: modeloEmUso(FEATURE_KEY),
      acao_run_id: run.id,
      operacao: "atualizar",
    },
  });
  const saldo = await recordAndSaldo(
    t.admin,
    t.empresaId,
    t.userId,
    run.id as string,
    tokens.in,
    tokens.out,
    tokens.calls
  );
  return respondFinal(
    {
      sessionId: t.sessionId,
      tipo: "acao",
      operacao: "atualizar",
      runId: run.id,
      custoCreditos: 1,
      agentes: [{ agente: t.agente, agente_label: t.label, motivo: t.motivo }],
      saldo,
    },
    t.req,
    t.wantsStream
  );
}

/** MCP e chat preparam o mesmo tipo protegido de run. Só a área Pendências aprova. */
async function prepararStatusNoChat(t: Turno, proposta: Proposta, tokens: Turno["tokens"]): Promise<Response> {
  const alvo = proposta.alvo_nome.trim() || proposta.projeto_nome.trim();
  let resposta =
    "Informe o código ou nome completo do projeto e um status ativo: Planejamento, Em andamento, Execução ou Revisão.";
  let runId: string | undefined;
  if (alvo && ehStatusProjetoAtivo(proposta.valor)) {
    // Igualdade literal, sem interpolação em filtros PostgREST e sempre no tenant da sessão.
    const [porCodigo, porNome] = await Promise.all([
      t.db
        .from("projetos_safe")
        .select("id,nome")
        .eq("empresa_id", t.empresaId)
        .eq("codigo_projeto", alvo)
        .is("deleted_at", null)
        .limit(2),
      t.db
        .from("projetos_safe")
        .select("id,nome")
        .eq("empresa_id", t.empresaId)
        .eq("nome", alvo)
        .is("deleted_at", null)
        .limit(2),
    ]);
    const encontrados = new Map([...(porCodigo.data ?? []), ...(porNome.data ?? [])].map((p) => [p.id, p]));
    if (porCodigo.error || porNome.error) {
      resposta = "Não consegui consultar o projeto com segurança. Tente novamente.";
    } else if (encontrados.size !== 1) {
      resposta = "Não identifiquei um único projeto. Informe o código exato do projeto.";
    } else {
      const projeto = [...encontrados.values()][0];
      const { data, error } = await t.db.rpc("mcp_projetos_preparar_chat", {
        p_projeto_id: projeto.id,
        p_status_destino: proposta.valor,
        p_chave: crypto.randomUUID(),
      });
      if (!error && typeof data?.id === "string" && data.status === "pending_review") {
        runId = data.id;
        resposta = `Preparei a mudança de status de ${projeto.nome} para ${proposta.valor}. Revise em Agentes → Pendências → Projetos. Nada foi alterado ainda.`;
      } else {
        resposta = "Não foi possível preparar esta alteração. Confira o status atual e suas permissões de projetos.";
      }
    }
  }
  await t.db.from("chat_messages").insert({
    session_id: t.sessionId,
    role: "assistant",
    content: resposta,
    meta: { agente: t.agente, agente_label: t.label, model: modeloEmUso(FEATURE_KEY) },
  });
  const saldo = await recordAndSaldo(t.admin, t.empresaId, t.userId, runId, tokens.in, tokens.out, tokens.calls);
  return respondFinal(
    {
      sessionId: t.sessionId,
      tipo: "resposta",
      resposta,
      agentes: [{ agente: t.agente, agente_label: t.label, motivo: t.motivo }],
      saldo,
    },
    t.req,
    t.wantsStream
  );
}
