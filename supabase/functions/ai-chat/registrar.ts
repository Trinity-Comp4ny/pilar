// Cadastros que o chat faz pelo mesmo mecanismo do conector MCP (chat_acao_* no banco, mesmas
// colunas, mesmo desfazer). O modelo só diz a ação, os valores e os NOMES citados; quem acha o
// registro é o código, sob o RLS do usuário, e nada é gravado antes da confirmação no card.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callGeminiStructured, modeloEmUso } from "../_shared/ai-client.ts";
import { z } from "../_shared/schemas.ts";
import { ACOES } from "../mcp/ferramenta-cadastro.ts";
import { comContexto } from "./contexto.ts";
import { hojeBR } from "./ferramentas.ts";
import { recordAndSaldo, respondFinal } from "./resposta.ts";
import { FEATURE_KEY } from "./schemas.ts";

/** Tarefa tem motor próprio no banco (chat_tarefa_*), o mesmo de preparar_nova_tarefa e preparar_edicao_tarefa. */
export const ACOES_DE_TAREFA = {
  tarefa_criar: "titulo*, prazo, responsavel (nome como o usuário disse). Em nomes: projeto*",
  tarefa_editar:
    'titulo (o novo), prazo, responsavel; para TIRAR prazo ou responsável escreva "remover". Em nomes: tarefa*, projeto. Status e prioridade não são daqui',
} as const;

export const ACOES_DO_CHAT = [
  "proposta_retorno",
  "cotacao_criar",
  "cotacao_editar",
  "material_criar",
  "material_movimento",
  "diario_criar",
  "diario_editar",
  "impedimento_criar",
  "obra_editar",
  "documento_criar",
  "documento_editar",
  "pessoa_editar",
  "tarefa_criar",
  "tarefa_editar",
] as const satisfies readonly (keyof typeof ACOES | keyof typeof ACOES_DE_TAREFA)[];
export type AcaoDoChat = (typeof ACOES_DO_CHAT)[number];

const Nome = z.string().max(200).nullish();

export const PedidoSchema = z.object({
  acao: z.string().max(40).nullish(),
  pergunta: z.string().max(300).nullish(),
  dados: z.record(z.union([z.string().max(2000), z.number(), z.null()])).nullish(),
  nomes: z
    .object({
      obra: Nome,
      projeto: Nome,
      proposta: Nome,
      disciplina: Nome,
      material: Nome,
      cotacao: Nome,
      documento: Nome,
      pessoa: Nome,
      data_do_diario: Nome,
      tarefa: Nome,
    })
    .nullish(),
});
export type Pedido = z.infer<typeof PedidoSchema>;
type Nomes = NonNullable<Pedido["nomes"]>;

const ehTarefa = (a: string): a is keyof typeof ACOES_DE_TAREFA => Object.hasOwn(ACOES_DE_TAREFA, a);

export const promptDeRegistro = (hoje: string) => `O usuário quer registrar ou alterar um dado do escritório.
Hoje é ${hoje}. Escolha UMA ação e extraia só o que o usuário disse. Ações e campos (* = obrigatório):
${ACOES_DO_CHAT.map((a) => `- ${a}: ${ehTarefa(a) ? ACOES_DE_TAREFA[a] : ACOES[a][1]}`).join("\n")}

Regras:
- "dados" usa somente os nomes de campo da ação. NUNCA preencha campo terminado em _id: escreva o nome citado em "nomes"
  (obra, projeto, proposta, disciplina, material, cotacao, documento, pessoa, tarefa; data_do_diario = AAAA-MM-DD do diário).
- Use a CONVERSA para resolver referências ("essa obra", "o mesmo material").
- Não invente valor, quantidade, data, nome nem texto. Datas em AAAA-MM-DD.
- Faltando um campo obrigatório, devolva a ação e uma "pergunta" curta.
- Se o pedido não for nenhuma dessas ações, devolva "acao": null.
Responda APENAS em JSON: {"acao": "...", "dados": {...}, "nomes": {...}, "pergunta": null}`;

type Alvo = {
  chave: keyof Nomes;
  /** Onde o id vai: coluna em "dados", ou "id" quando é o próprio registro editado. */
  destino: string;
  tabela: string;
  rotulo: string;
  oQue: string;
  /** Filtra por um id já resolvido (material e cotação são da obra; documento e disciplina, do projeto). */
  pai?: "obra_id" | "projeto_id";
  opcional?: boolean;
  semLixeira?: boolean;
};

const OBRA = (destino: string): Alvo => ({
  chave: "obra",
  destino,
  tabela: "obras",
  rotulo: "nome",
  oQue: "a obra",
});
const PROJETO: Alvo = {
  chave: "projeto",
  destino: "projeto_id",
  tabela: "projetos",
  rotulo: "nome",
  oQue: "o projeto",
};
const DIARIO = (destino: string): Alvo => ({
  chave: "data_do_diario",
  destino,
  tabela: "obra_rdo",
  rotulo: "data",
  oQue: "o diário desse dia",
  pai: "obra_id",
  semLixeira: true,
});

export const ALVOS: Record<AcaoDoChat, Alvo[]> = {
  proposta_retorno: [
    { chave: "proposta", destino: "proposta_id", tabela: "propostas", rotulo: "titulo", oQue: "a proposta" },
  ],
  cotacao_criar: [OBRA("obra_id")],
  cotacao_editar: [
    OBRA("obra_id"),
    { chave: "cotacao", destino: "id", tabela: "obra_cotacao", rotulo: "descricao", oQue: "a cotação", pai: "obra_id" },
  ],
  material_criar: [OBRA("obra_id")],
  material_movimento: [
    OBRA("obra_id"),
    {
      chave: "material",
      destino: "obra_material_id",
      tabela: "obra_material",
      rotulo: "nome",
      oQue: "o material",
      pai: "obra_id",
    },
  ],
  diario_criar: [OBRA("obra_id")],
  diario_editar: [OBRA("obra_id"), DIARIO("id")],
  impedimento_criar: [OBRA("obra_id"), DIARIO("rdo_id")],
  obra_editar: [OBRA("id")],
  documento_criar: [
    PROJETO,
    {
      chave: "disciplina",
      destino: "disciplina_id",
      tabela: "projeto_disciplinas",
      rotulo: "nome",
      oQue: "a disciplina",
      pai: "projeto_id",
      opcional: true,
      semLixeira: true,
    },
  ],
  documento_editar: [
    PROJETO,
    {
      chave: "documento",
      destino: "id",
      tabela: "documentos",
      rotulo: "titulo",
      oQue: "o documento",
      pai: "projeto_id",
      semLixeira: true,
    },
  ],
  pessoa_editar: [{ chave: "pessoa", destino: "id", tabela: "pessoas", rotulo: "nome", oQue: "a pessoa" }],
  tarefa_criar: [PROJETO],
  tarefa_editar: [
    { ...PROJETO, opcional: true },
    {
      chave: "tarefa",
      destino: "id",
      tabela: "tarefas",
      rotulo: "titulo",
      oQue: "a tarefa",
      pai: "projeto_id",
      semLixeira: true,
    },
  ],
};

export type Resolvido =
  { ok: true; id: string | null; dados: Record<string, unknown> } | { ok: false; pergunta: string };

const literal = (texto: string) => texto.replace(/[\\%_]/g, "\\$&");

/** Troca os nomes citados pelos ids. Nenhum ou mais de um achado vira pergunta, nunca palpite. */
export async function resolverAlvos(
  db: SupabaseClient,
  acao: AcaoDoChat,
  dados: Record<string, unknown>,
  nomes: Nomes
): Promise<Resolvido> {
  // Id que o modelo tenha escrito por conta própria não vale.
  const saida = Object.fromEntries(
    Object.entries(dados).filter(([k, v]) => !k.endsWith("_id") && v !== null && v !== "")
  ) as Record<string, unknown>;
  const achados: Record<string, string> = {};
  let id: string | null = null;

  for (const alvo of ALVOS[acao]) {
    const nome = (nomes[alvo.chave] ?? "").trim();
    if (!nome && alvo.opcional) continue;
    const ehData = alvo.rotulo === "data";
    if (!nome || (ehData && !/^\d{4}-\d{2}-\d{2}$/.test(nome))) {
      return { ok: false, pergunta: ehData ? "De que dia é o diário?" : `Qual é ${alvo.oQue}?` };
    }
    let consulta = db.from(alvo.tabela).select(`id, ${alvo.rotulo}`);
    consulta = ehData ? consulta.eq(alvo.rotulo, nome) : consulta.ilike(alvo.rotulo, `%${literal(nome)}%`);
    if (alvo.pai && achados[alvo.pai]) consulta = consulta.eq(alvo.pai, achados[alvo.pai]);
    if (!alvo.semLixeira) consulta = consulta.is("deleted_at", null);
    const { data, error } = await consulta.limit(6);
    if (error) throw new Error("Falha ao procurar o registro");
    const linhas = (data ?? []) as unknown as Array<Record<string, string>>;
    // Nome exato ganha de "contém": "Casa" não pode empatar com "Casa de praia".
    const exatas = linhas.filter((l) => l[alvo.rotulo]?.toLocaleLowerCase("pt-BR") === nome.toLocaleLowerCase("pt-BR"));
    const escolhidas = exatas.length === 1 ? exatas : linhas;
    if (escolhidas.length === 0) return { ok: false, pergunta: `Não achei ${alvo.oQue} "${nome}". Qual é?` };
    if (escolhidas.length > 1) {
      const opcoes = escolhidas.slice(0, 5).map((l) => l[alvo.rotulo]);
      return { ok: false, pergunta: `Achei mais de um para "${nome}": ${opcoes.join(", ")}. Qual deles?` };
    }
    const achado = escolhidas[0].id;
    achados[alvo.destino === "id" ? alvo.chave : alvo.destino] = achado;
    if (alvo.destino === "id") id = achado;
    // O registro editado não leva o pai nas colunas; quem cria leva.
    else saida[alvo.destino] = achado;
  }

  // Editar e impedimento usam a obra só para achar o registro.
  if (id || acao === "impedimento_criar") {
    delete saida.obra_id;
    delete saida.projeto_id;
  }
  return { ok: true, id, dados: saida };
}

type Turno = {
  db: SupabaseClient;
  admin: SupabaseClient;
  req: Request;
  wantsStream: boolean;
  sessionId: string;
  userId: string;
  empresaId: string;
  historico: string;
  message: string;
  focoProjeto: string;
  agente: string;
  label: string;
  motivo: string;
  tokens: { in: number; out: number; calls: number };
};

export async function processarRegistro(t: Turno): Promise<Response> {
  const extr = await callGeminiStructured(
    {
      systemPrompt: promptDeRegistro(hojeBR()),
      userMessage: comContexto(t.historico, t.message, "Extraia o registro pedido." + t.focoProjeto),
      empresaId: t.empresaId,
      tipo: FEATURE_KEY,
      conversationId: t.sessionId,
    },
    PedidoSchema
  );
  const tokens = {
    in: t.tokens.in + extr.tokensEntrada,
    out: t.tokens.out + extr.tokensSaida,
    calls: t.tokens.calls + extr.attempts,
  };
  const agentes = [{ agente: t.agente, agente_label: t.label, motivo: t.motivo }];

  const responder = async (resposta: string, runId?: string) => {
    await t.db.from("chat_messages").insert({
      session_id: t.sessionId,
      role: "assistant",
      content: resposta,
      meta: {
        agente: t.agente,
        agente_label: t.label,
        model: modeloEmUso(FEATURE_KEY),
        ...(runId && { cadastro_run_id: runId }),
      },
    });
    const saldo = await recordAndSaldo(t.admin, t.empresaId, t.userId, runId, tokens.in, tokens.out, tokens.calls);
    return respondFinal(
      runId
        ? { sessionId: t.sessionId, tipo: "cadastro", runId, custoCreditos: 1, agentes, saldo }
        : { sessionId: t.sessionId, tipo: "resposta", resposta, agentes, saldo },
      t.req,
      t.wantsStream
    );
  };

  const { acao, pergunta, dados, nomes } = extr.data;
  if (!acao || !(ACOES_DO_CHAT as readonly string[]).includes(acao)) {
    return responder("Não entendi o que registrar. Diga o que é e em qual obra, projeto ou proposta.");
  }
  if (pergunta) return responder(pergunta);

  const alvos = await resolverAlvos(t.db, acao as AcaoDoChat, dados ?? {}, nomes ?? {});
  if (!alvos.ok) return responder(alvos.pergunta);

  if (ehTarefa(acao)) return prepararTarefa(t, alvos, responder);

  const { data, error } = await t.admin.rpc("chat_acao_preparar", {
    p_acao: acao,
    p_id: alvos.id,
    p_dados: alvos.dados,
    p_quem: { empresa_id: t.empresaId, usuario_id: t.userId, chave_requisicao: crypto.randomUUID() },
  });
  if (error?.code === "42501") return responder("Seu acesso não permite registrar isso. Nada mudou.");
  if (error || typeof data?.id !== "string") {
    return responder("Não consegui preparar. Confira os campos obrigatórios e os valores. Nada mudou.");
  }
  return responder("Preparei para você confirmar. Nada mudou ainda.", data.id);
}

async function prepararTarefa(
  t: Turno,
  alvos: Extract<Resolvido, { ok: true }>,
  responder: (resposta: string, runId?: string) => Promise<Response>
): Promise<Response> {
  const campos = Object.fromEntries(
    ["titulo", "prazo", "responsavel"]
      .filter((c) => c in alvos.dados)
      .map((c) => [c, alvos.dados[c] === "remover" ? null : alvos.dados[c]])
  );
  const { data, error } = await t.admin.rpc("chat_tarefa_preparar", {
    p_rascunho: {
      ...campos,
      ...(alvos.id ? { tarefa_id: alvos.id } : { projeto_id: alvos.dados.projeto_id }),
      empresa_id: t.empresaId,
      usuario_id: t.userId,
      chave_requisicao: crypto.randomUUID(),
    },
  });
  if (error?.code === "42501") return responder("Criar e editar tarefa por aqui é da gestão. Nada mudou.");
  if (!error && data?.status === "responsavel_indefinido") {
    const opcoes = (data.opcoes ?? []) as string[];
    return responder(
      opcoes.length
        ? `Há mais de uma pessoa com esse nome: ${opcoes.join(", ")}. Qual delas?`
        : "Não encontrei essa pessoa no escritório. Qual é o nome?"
    );
  }
  if (error || typeof data?.id !== "string") {
    return responder("Não consegui preparar. Confira o projeto, que precisa estar ativo, e o prazo. Nada mudou.");
  }
  return responder("Preparei para você confirmar. Nada mudou ainda.", data.id);
}

export const ConfirmacaoSchema = z
  .object({ confirmacao: z.object({ runId: z.string().uuid(), aprovar: z.boolean() }).strict() })
  .strict();

/** O sim (ou não) do card. O banco confere dono, prazo, limite, acesso e se o registro mudou. */
export async function confirmarRegistro(
  admin: SupabaseClient,
  userId: string,
  c: { runId: string; aprovar: boolean }
): Promise<{ status: number; corpo: Record<string, unknown> }> {
  const pedido = await admin
    .from("agent_runs")
    .select("agent_type")
    .eq("id", c.runId)
    .eq("created_by", userId)
    .maybeSingle();
  const funcao = pedido.data?.agent_type === "mcp_tarefa_edicao" ? "chat_tarefa_confirmar" : "chat_acao_confirmar";
  const { data, error } = await admin.rpc(funcao, {
    p_run_id: c.runId,
    p_usuario: userId,
    p_aprovar: c.aprovar,
  });
  if (!error && data?.status === "limite") {
    return { status: 429, corpo: { error: "Muitas mudanças em poucos minutos. Tente de novo daqui a pouco." } };
  }
  if (!error && typeof data?.status === "string") return { status: 200, corpo: { status: data.status } };
  if (error?.code === "40001") {
    return { status: 409, corpo: { error: "O registro mudou desde o pedido. Peça de novo." } };
  }
  if (error?.code === "22023") {
    return { status: 409, corpo: { error: "Este pedido venceu. Peça de novo." } };
  }
  return { status: 403, corpo: { error: "Não foi possível confirmar. Nada mudou." } };
}
