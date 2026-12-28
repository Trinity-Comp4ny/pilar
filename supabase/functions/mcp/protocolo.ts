/**
 * Protocolo MCP do conector da Pilar (SPEC 151): JSON-RPC 2.0 sobre "Streamable HTTP", sem
 * sessão e sem stream (cada POST recebe uma resposta JSON). É o mínimo que ChatGPT, Claude e
 * outros clientes MCP precisam para descobrir e chamar ferramentas: initialize, ping,
 * tools/list e tools/call. Notificação (mensagem sem id) recebe 202 sem corpo.
 *
 * Este módulo não sabe nada de HTTP nem de banco: recebe a mensagem e um contexto com as
 * ferramentas e devolve a resposta. Isso deixa o protocolo testável sem rede.
 */

import { LISTA_DE_PERGUNTAS, montarPergunta } from "./perguntas.ts";
import type { ProtocoloModerno } from "./confirmacao-nativa.ts";

/** Versões do protocolo que este servidor fala, da mais nova para a mais antiga. */
export const VERSOES_SUPORTADAS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;

/** Versão sem handshake: cada pedido diz a sua em `_meta`. Só ligada onde há confirmação. */
export const VERSAO_MODERNA = "2026-07-28";
export const META_VERSAO = "io.modelcontextprotocol/protocolVersion";
export const META_CAPACIDADES = "io.modelcontextprotocol/clientCapabilities";
export const ERRO_VERSAO_NAO_SUPORTADA = -32022;

export const INFO_DO_SERVIDOR = { name: "pilar", title: "Pilar", version: "1.0.0" } as const;

/** Orientação ao modelo que usa o conector (vai no initialize). */
export const INSTRUCOES = [
  "Conector da Pilar, a gestão do escritório de engenharia e arquitetura do usuário.",
  "Acesso somente leitura: projetos, obras, orçamento, propostas, leads, clientes, equipe e financeiro da empresa de quem conectou.",
  "Para totais, períodos e comparações use consultar_dados; listar_dados_disponiveis mostra o que existe. Avise sempre sobre as lacunas do resultado e nunca invente número.",
  "Cada usuário só vê o que o perfil dele vê no app; quem não vê dinheiro recebe os valores vazios.",
  "Valores em reais (BRL). Datas no formato AAAA-MM-DD.",
  "Para criar ou alterar algo, oriente o usuário a fazer na Pilar (app.pilarsoft.com.br).",
].join(" ");

/** Limite de mensagens em lote, inclusive notificações. */
export const MAX_MENSAGENS_LOTE = 10;

export const ERRO_PARSE = -32700;
export const ERRO_REQUISICAO_INVALIDA = -32600;
export const ERRO_METODO_DESCONHECIDO = -32601;
export const ERRO_PARAMETROS_INVALIDOS = -32602;
export const ERRO_INTERNO = -32603;

type IdJsonRpc = string | number | null;

export interface RespostaJsonRpc {
  jsonrpc: "2.0";
  id: IdJsonRpc;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** Ferramenta como o cliente vê no tools/list. */
export interface DescricaoFerramenta {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, unknown>;
}

/** Resultado de uma ferramenta: texto para o modelo ler e o mesmo dado estruturado. */
export interface ResultadoFerramenta {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface ContextoMcp {
  ferramentas: DescricaoFerramenta[];
  /** Orientação específica quando o beta de preparação está disponível. */
  instrucoes?: string;
  /** Atende também a 2026-07-28 (server/discover e perguntas ao usuário). */
  moderno?: boolean;
  /**
   * Executa a ferramenta. Devolve null quando o nome não existe (vira erro de parâmetro).
   * Erro de negócio (sem acesso, entrada inválida) volta como `isError`, para o modelo ler.
   */
  executar: (
    nome: string,
    argumentos: Record<string, unknown>,
    moderno?: ProtocoloModerno
  ) => Promise<ResultadoFerramenta | Record<string, unknown> | null>;
}

export function resultadoOk(dados: Record<string, unknown>): ResultadoFerramenta {
  return { content: [{ type: "text", text: JSON.stringify(dados, null, 2) }], structuredContent: dados };
}

export function resultadoErro(mensagem: string): ResultadoFerramenta {
  return { content: [{ type: "text", text: mensagem }], isError: true };
}

function erro(id: IdJsonRpc, code: number, message: string): RespostaJsonRpc {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

function idValido(valor: unknown): valor is IdJsonRpc {
  return valor === null || typeof valor === "string" || (typeof valor === "number" && Number.isFinite(valor));
}

/** Versão a responder no initialize: a do cliente se a conhecemos, senão a mais nova nossa. */
export function negociarVersao(pedida: unknown): string {
  return typeof pedida === "string" && (VERSOES_SUPORTADAS as readonly string[]).includes(pedida)
    ? pedida
    : VERSOES_SUPORTADAS[0];
}

/** Processa uma mensagem JSON-RPC. Devolve null para notificação (sem resposta). */
export async function processarMensagem(mensagem: unknown, ctx: ContextoMcp): Promise<RespostaJsonRpc | null> {
  if (!ehObjeto(mensagem) || mensagem.jsonrpc !== "2.0" || typeof mensagem.method !== "string") {
    const id = ehObjeto(mensagem) && idValido(mensagem.id) ? mensagem.id : null;
    return erro(id, ERRO_REQUISICAO_INVALIDA, "Requisição JSON-RPC inválida");
  }

  // Sem id é notificação (notifications/initialized, notifications/cancelled...): não responde.
  if (!("id" in mensagem)) return null;
  if (!idValido(mensagem.id)) return erro(null, ERRO_REQUISICAO_INVALIDA, "id inválido");

  const id = mensagem.id;
  const params = ehObjeto(mensagem.params) ? mensagem.params : {};
  const meta = ehObjeto(params._meta) ? params._meta : {};
  const moderno = !!ctx.moderno && typeof meta[META_VERSAO] === "string" && mensagem.method !== "initialize";
  if (moderno && meta[META_VERSAO] !== VERSAO_MODERNA && mensagem.method !== "server/discover") {
    return {
      jsonrpc: "2.0",
      id,
      error: {
        code: ERRO_VERSAO_NAO_SUPORTADA,
        message: "Versão do protocolo não suportada",
        data: { supported: [VERSAO_MODERNA, ...VERSOES_SUPORTADAS], requested: meta[META_VERSAO] },
      },
    };
  }

  const resposta = await despachar(mensagem.method, id, params, meta, moderno, ctx);
  if (!moderno || !ehObjeto(resposta.result)) return resposta;
  // 2026-07-28 exige resultType em todo resultado e validade de cache nas listas.
  const listas = ["server/discover", "tools/list", "prompts/list"];
  return {
    ...resposta,
    result: {
      resultType: "complete",
      ...(listas.includes(mensagem.method) && { ttlMs: 0, cacheScope: "private" }),
      ...resposta.result,
    },
  };
}

async function despachar(
  metodo: string,
  id: IdJsonRpc,
  params: Record<string, unknown>,
  meta: Record<string, unknown>,
  moderno: boolean,
  ctx: ContextoMcp
): Promise<RespostaJsonRpc> {
  switch (metodo) {
    case "server/discover":
      if (!ctx.moderno) return erro(id, ERRO_METODO_DESCONHECIDO, `Método não suportado: ${metodo}`);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          resultType: "complete",
          ttlMs: 0,
          cacheScope: "private",
          supportedVersions: [VERSAO_MODERNA, ...VERSOES_SUPORTADAS],
          capabilities: { tools: {}, prompts: {} },
          instructions: ctx.instrucoes ?? INSTRUCOES,
          _meta: { "io.modelcontextprotocol/serverInfo": INFO_DO_SERVIDOR },
        },
      };

    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: negociarVersao(params.protocolVersion),
          capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
          serverInfo: INFO_DO_SERVIDOR,
          instructions: ctx.instrucoes ?? INSTRUCOES,
        },
      };

    case "ping":
      return { jsonrpc: "2.0", id, result: {} };

    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: ctx.ferramentas } };

    case "prompts/list":
      return { jsonrpc: "2.0", id, result: { prompts: LISTA_DE_PERGUNTAS } };

    case "prompts/get": {
      const pergunta = montarPergunta(params.name, params.arguments);
      if (pergunta === null) return erro(id, ERRO_PARAMETROS_INVALIDOS, "Pergunta desconhecida");
      if (typeof pergunta === "string") return erro(id, ERRO_PARAMETROS_INVALIDOS, pergunta);
      return { jsonrpc: "2.0", id, result: pergunta };
    }

    case "tools/call": {
      if (typeof params.name !== "string" || params.name === "") {
        return erro(id, ERRO_PARAMETROS_INVALIDOS, "Informe o nome da ferramenta");
      }
      const argumentos = params.arguments === undefined ? {} : params.arguments;
      if (!ehObjeto(argumentos)) {
        return erro(id, ERRO_PARAMETROS_INVALIDOS, "Os argumentos da ferramenta precisam ser um objeto");
      }
      if (!ctx.ferramentas.some((f) => f.name === params.name)) {
        return erro(id, ERRO_PARAMETROS_INVALIDOS, "Ferramenta desconhecida");
      }
      const capacidades = meta[META_CAPACIDADES];
      const elicitation = ehObjeto(capacidades) ? capacidades.elicitation : undefined;
      const resultado = await ctx.executar(
        params.name,
        argumentos,
        moderno
          ? {
              // `elicitation: {}` vale como formulário; só `url` não serve.
              perguntaAoUsuario: ehObjeto(elicitation) && (!!elicitation.form || Object.keys(elicitation).length === 0),
              inputResponses: params.inputResponses,
              requestState: params.requestState,
            }
          : undefined
      );
      if (!resultado) return erro(id, ERRO_PARAMETROS_INVALIDOS, "Ferramenta desconhecida");
      return { jsonrpc: "2.0", id, result: resultado };
    }

    default:
      return erro(id, ERRO_METODO_DESCONHECIDO, `Método não suportado: ${metodo}`);
  }
}

/**
 * Processa o corpo do POST: uma mensagem ou um lote (versões antigas do protocolo mandam
 * lote). Devolve null quando nada precisa de resposta (só notificações).
 */
export async function processarCorpo(
  corpo: unknown,
  ctx: ContextoMcp
): Promise<RespostaJsonRpc | RespostaJsonRpc[] | null> {
  if (corpo === null || corpo === undefined) return erro(null, ERRO_PARSE, "JSON inválido");
  if (!Array.isArray(corpo)) return processarMensagem(corpo, ctx);
  if (corpo.length === 0) return erro(null, ERRO_REQUISICAO_INVALIDA, "Lote vazio");

  if (corpo.length > MAX_MENSAGENS_LOTE) return erro(null, ERRO_REQUISICAO_INVALIDA, "Lote excede o limite");

  const respostas: RespostaJsonRpc[] = [];
  for (const mensagem of corpo) {
    const resposta = await processarMensagem(mensagem, ctx);
    if (resposta) respostas.push(resposta);
  }
  return respostas.length > 0 ? respostas : null;
}

// ---------------------------------------------------------------------------
// Autorização (OAuth 2.1, RFC 9728): como o cliente descobre onde fazer login
// ---------------------------------------------------------------------------

export interface EnderecosMcp {
  /** URL pública do servidor MCP, a mesma que o usuário cola no ChatGPT/Claude. */
  recurso: string;
  /** Emissor dos tokens (Supabase Auth): `<url pública da API>/auth/v1`. */
  servidorDeAutorizacao: string;
}

/** URL do documento de metadados do recurso protegido (RFC 9728). */
export function urlDosMetadados(enderecos: EnderecosMcp): string {
  return `${enderecos.recurso.replace(/\/$/, "")}/.well-known/oauth-protected-resource`;
}

/** Metadados do recurso protegido: dizem ao cliente qual servidor emite o token. */
export function metadadosDoRecurso(enderecos: EnderecosMcp): Record<string, unknown> {
  return {
    resource: enderecos.recurso,
    authorization_servers: [enderecos.servidorDeAutorizacao],
    bearer_methods_supported: ["header"],
    scopes_supported: ["openid", "email", "profile"],
    resource_name: "Pilar",
    resource_documentation: "https://www.pilarsoft.com.br",
  };
}

/** Cabeçalho WWW-Authenticate do 401: aponta o cliente para os metadados (início do OAuth). */
export function cabecalhoNaoAutorizado(enderecos: EnderecosMcp, tokenInvalido: boolean): string {
  const base = `Bearer resource_metadata="${urlDosMetadados(enderecos)}"`;
  return tokenInvalido ? `${base}, error="invalid_token"` : base;
}
