// mcp — conector da Pilar para ChatGPT, Claude e outros clientes MCP (SPEC 151).
//
// O usuário cola a URL do conector no ChatGPT/Claude. O cliente chama esta função sem token,
// recebe 401 com o endereço dos metadados (RFC 9728), descobre o servidor OAuth 2.1 do
// Supabase Auth, manda o usuário para a tela de autorização da Pilar (/oauth/autorizar) e
// volta com um token do usuário. Daí em diante cada chamada traz esse token.
//
// Consultas são leitura e com o cliente do usuário: a RLS decide o que aparece, igual ao app. O token
// de app externo não escreve diretamente (pre-request do banco e recusarAppExterno nas
// outras funções); esta é a única função que o aceita.
//
// verify_jwt = false no config.toml: o 401 precisa sair DAQUI, com o WWW-Authenticate que
// inicia o OAuth. O gateway devolveria um 401 seco e o cliente não saberia onde fazer login.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withSentry, setSentryUser } from "../_shared/sentry.ts";
import { checkDbRateLimit, limitarOuResponder } from "../_shared/db-rate-limit.ts";
import { lerCorpoMcp } from "./entrada.ts";
import { lerBearer, verificarUsuarioOAuth } from "./auth-bearer.ts";
import { createLogger } from "../_shared/logger.ts";
import { claimsDoToken, clientIdDoAppExterno } from "../_shared/app-externo.ts";
import { DESCRICOES, executarFerramenta } from "./ferramentas.ts";
import { areasBloqueadas, NOME_DA_AREA } from "./acesso.ts";
import { escritaFinanceiraStaging, sessaoExternaVerificada } from "./ativacao-financeira.ts";
import {
  montarCapacidades,
  anunciaFerramenta,
  recusa,
  escritaProjetoStaging,
  FERRAMENTA_CAPACIDADES,
} from "./capacidades.ts";
import {
  executarPreparacaoProjetoStatus,
  FERRAMENTA_PROJETO_STATUS,
  permissaoProjetoAtiva,
} from "./ferramenta-projeto-status.ts";
import {
  executarPreparacaoFinanceira,
  FERRAMENTA_FINANCEIRA,
  permissaoFinanceiraAtiva,
} from "./ferramenta-financeira.ts";
import {
  executarPreparacaoTarefaStatus,
  FERRAMENTA_TAREFA_STATUS,
  permissaoTarefaAtiva,
} from "./ferramenta-tarefa-status.ts";
import {
  executarPreparacaoEdicaoTarefa,
  FERRAMENTA_EDITAR_TAREFA,
  FERRAMENTA_NOVA_TAREFA,
} from "./ferramenta-tarefa-edicao.ts";
import {
  executarPreparacaoLead,
  FERRAMENTA_ETAPA_LEAD,
  FERRAMENTA_NOVO_LEAD,
  permissaoLeadAtiva,
} from "./ferramenta-lead.ts";
import {
  DOMINIOS,
  executarCadastro,
  ferramentasCadastro,
  NOME_BUSCAR,
  NOME_PREPARAR,
  permissoesCadastro,
} from "./ferramenta-cadastro.ts";
import { executarConfirmacao, FERRAMENTA_CONFIRMAR } from "./ferramenta-confirmar.ts";
import { executarOperacao, ferramentasOperacao } from "./ferramenta-operacao.ts";
import {
  executarOperacaoFinanceira,
  FERRAMENTA_BAIXA,
  FERRAMENTA_CADASTRO_FINANCEIRO,
  FERRAMENTA_FOLHA,
} from "./ferramenta-operacao-financeira.ts";
import {
  cabecalhoNaoAutorizado,
  type EnderecosMcp,
  metadadosDoRecurso,
  processarCorpo,
  META_VERSAO,
  resultadoErro,
  resultadoOk,
} from "./protocolo.ts";

const log = createLogger("mcp");

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

/** Chamadas por usuário por minuto: uma conversa faz poucas; isso só segura abuso e laço. */
const CHAMADAS_POR_MINUTO = 120;

/**
 * Endereços públicos. Com domínio próprio (api.pilarsoft.com.br), MCP_PUBLIC_URL e
 * MCP_AUTH_ISSUER apontam para ele e o usuário nunca vê o endereço do provedor. Sem eles, o
 * padrão é o endereço do projeto, que funciona igual.
 */
function enderecos(): EnderecosMcp {
  const base = SUPABASE_URL.replace(/\/$/, "");
  return {
    recurso: (Deno.env.get("MCP_PUBLIC_URL") ?? `${base}/functions/v1/mcp`).replace(/\/$/, ""),
    servidorDeAutorizacao: (Deno.env.get("MCP_AUTH_ISSUER") ?? `${base}/auth/v1`).replace(/\/$/, ""),
  };
}

// O cliente MCP é um servidor (ChatGPT, Claude) ou um app de desktop, não uma página do app:
// CORS aberto não expõe nada, porque toda resposta com dado exige o token no header.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, content-type, mcp-protocol-version, mcp-session-id, mcp-method, mcp-name",
  "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
  "Access-Control-Expose-Headers": "www-authenticate, mcp-session-id",
};

function resposta(corpo: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(corpo === null ? null : JSON.stringify(corpo), {
    status,
    headers: {
      ...CORS,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      ...(corpo !== null && { "Content-Type": "application/json" }),
      ...extra,
    },
  });
}

function naoAutorizado(tokenInvalido: boolean): Response {
  return resposta(
    {
      error: tokenInvalido ? "invalid_token" : "unauthorized",
      error_description: "Conecte sua conta da Pilar.",
    },
    401,
    { "WWW-Authenticate": cabecalhoNaoAutorizado(enderecos(), tokenInvalido) }
  );
}

/**
 * Motivo para não servir dados, ou null. Espelha o PrivateRoute do app: assinatura cancelada
 * (fora do período pago) ou expirada sem a janela de somente leitura bloqueia o acesso.
 */
async function bloqueioDaEmpresa(admin: SupabaseClient, empresaId: string): Promise<string | null> {
  const [{ data: assinatura, error: erroAssinatura }, { data: empresa, error: erroEmpresa }] = await Promise.all([
    admin.from("pilar_subscriptions").select("status, current_period_end").eq("empresa_id", empresaId).maybeSingle(),
    admin.from("empresas").select("leitura_desde").eq("id", empresaId).maybeSingle(),
  ]);
  if (erroAssinatura || erroEmpresa || !empresa) {
    log.warn("não foi possível validar acesso do escritório");
    return "Não foi possível validar o acesso do escritório. Tente novamente em instantes.";
  }
  if (!assinatura) return null;
  const aindaPago =
    assinatura.status === "canceled" &&
    assinatura.current_period_end &&
    new Date(String(assinatura.current_period_end)) > new Date();
  if (assinatura.status === "canceled" && !aindaPago) {
    return "A assinatura da Pilar deste escritório está cancelada. Regularize no app para voltar a consultar.";
  }
  if (assinatura.status === "expired" && !empresa?.leitura_desde) {
    return "A assinatura da Pilar deste escritório expirou. Regularize no app para voltar a consultar.";
  }
  return null;
}

function cabecalhosDivergem(headers: Headers, corpo: unknown): boolean {
  const mensagem = corpo as { method?: unknown; params?: { name?: unknown; _meta?: Record<string, unknown> } } | null;
  const versao = mensagem?.params?._meta?.[META_VERSAO];
  if (typeof versao !== "string") return false;
  // Ausência é tolerada: nada aqui é roteado por cabeçalho.
  const difere = (nome: string, valor: unknown) => {
    const recebido = headers.get(nome);
    return recebido !== null && !recebido.startsWith("=?") && recebido !== valor;
  };
  return (
    difere("mcp-protocol-version", versao) ||
    difere("mcp-method", mensagem?.method) ||
    (mensagem?.method === "tools/call" && difere("mcp-name", mensagem.params?.name))
  );
}

// Token de app externo só lê a API por aqui: o banco confere este segredo (pre_request).
let segredoConector: string | null = null;
async function cabecalhoDoConector(): Promise<Record<string, string>> {
  if (!segredoConector) {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await admin.rpc("segredo_do_conector");
    segredoConector = typeof data === "string" ? data : null;
  }
  const cabecalho: Record<string, string> = {};
  if (segredoConector) cabecalho["x-pilar-conector"] = segredoConector;
  return cabecalho;
}

serve(
  withSentry("mcp", async (req: Request) => {
    if (req.method === "OPTIONS") return resposta(null, 204);

    const caminho = new URL(req.url).pathname;
    if (caminho.endsWith("/.well-known/oauth-protected-resource")) {
      if (req.method !== "GET") return resposta({ error: "method_not_allowed" }, 405, { Allow: "GET" });
      return resposta(metadadosDoRecurso(enderecos()), 200, {
        "Cache-Control": "public, max-age=3600",
      });
    }

    // Clientes podem sondar GET/HEAD antes de iniciar o OAuth. Não substituir
    // o desafio RFC 9728 por um 405 prematuro (parece servidor indisponível).
    if (!["POST", "GET", "HEAD"].includes(req.method))
      return resposta({ error: "method_not_allowed" }, 405, {
        Allow: "POST, GET, HEAD, OPTIONS",
      });

    const jwt = lerBearer(req.headers.get("Authorization"));
    if (!jwt) return naoAutorizado(false);
    const authHeader = `Bearer ${jwt}`;

    const comoUsuario = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader, ...(await cabecalhoDoConector()) } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: erroAuth,
    } = await verificarUsuarioOAuth(comoUsuario, jwt);
    if (erroAuth || !user) return naoAutorizado(true);

    // Stateless Streamable HTTP: GET autenticado continua 405 (não oferece SSE).
    // HEAD é somente prova autenticada de alcance, sem consultar dados do escritório.
    if (req.method === "GET") return resposta(null, 405, { Allow: "POST, HEAD, OPTIONS" });
    if (req.method === "HEAD") return resposta(null, 204);

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const limite = await limitarOuResponder(admin, req, {
      bucket: "mcp",
      key: `uid:${user.id}`,
      max: CHAMADAS_POR_MINUTO,
      windowSeconds: 60,
    });
    if (limite) return limite;

    const { data: perfil } = await comoUsuario.from("profiles").select("empresa_id").eq("id", user.id).maybeSingle();
    const empresaId = (perfil?.empresa_id as string | undefined) ?? null;
    if (!empresaId) {
      return resposta(
        {
          error: "forbidden",
          error_description: "Conta sem escritório na Pilar.",
        },
        403
      );
    }
    setSentryUser({ id: user.id, empresa_id: empresaId });

    const clientId = clientIdDoAppExterno(authHeader);
    const bloqueio = await bloqueioDaEmpresa(admin, empresaId);

    const sessionId = sessaoExternaVerificada(clientId, claimsDoToken(authHeader)?.session_id);
    const financeiroHabilitado = escritaFinanceiraStaging(SUPABASE_URL, Deno.env.get("MCP_FINANCEIRO_WRITE_ENABLED"));
    const projetoHabilitado = escritaProjetoStaging(SUPABASE_URL, Deno.env.get("MCP_PROJETOS_WRITE_ENABLED"));
    const tarefaHabilitado =
      projetoHabilitado && escritaProjetoStaging(SUPABASE_URL, Deno.env.get("MCP_TAREFAS_WRITE_ENABLED"));
    // Leads usa a mesma chave de ambiente de projetos: só existe em staging.
    const leadHabilitado = projetoHabilitado;
    const bloqueadas = await areasBloqueadas(comoUsuario, clientId);
    const [financeiroConcedido, projetoConcedido, tarefaConcedido, leadConcedido] =
      !bloqueio && sessionId
        ? await Promise.all([
            financeiroHabilitado ? permissaoFinanceiraAtiva(comoUsuario, clientId) : false,
            projetoHabilitado ? permissaoProjetoAtiva(comoUsuario, clientId) : false,
            tarefaHabilitado ? permissaoTarefaAtiva(comoUsuario, clientId) : false,
            leadHabilitado ? permissaoLeadAtiva(comoUsuario, clientId) : false,
          ])
        : [false, false, false, false];
    // "Sem acesso" vale mais que uma permissão de editar que tenha sobrado.
    const financeiroAutorizado = financeiroConcedido && !bloqueadas.has("financeiro");
    const projetoAutorizado = projetoConcedido && !bloqueadas.has("projetos");
    const tarefaAutorizado = tarefaConcedido && !bloqueadas.has("tarefas");
    const leadAutorizado = leadConcedido && !bloqueadas.has("leads");
    const cadastrosAutorizados = (
      !bloqueio && sessionId && leadHabilitado ? await permissoesCadastro(comoUsuario, clientId) : []
    ).filter((d) => !bloqueadas.has(d === "novos_projetos" ? "projetos" : d));
    const capacidades = montarCapacidades({
      bloqueado: !!bloqueio,
      sessao: !!sessionId,
      financeiroHabilitado,
      projetoHabilitado,
      tarefaHabilitado,
      leadHabilitado,
      financeiroAutorizado,
      projetoAutorizado,
      tarefaAutorizado,
      leadAutorizado,
      cadastrosAutorizados,
    });
    const cadastros = ferramentasCadastro(DOMINIOS.filter((d) => anunciaFerramenta(capacidades[d])));
    const operacoes = ferramentasOperacao(DOMINIOS.filter((d) => anunciaFerramenta(capacidades[d])));
    const nomesDeOperacao = operacoes.map((f) => f.name);
    const deDinheiro = [FERRAMENTA_BAIXA, FERRAMENTA_CADASTRO_FINANCEIRO, FERRAMENTA_FOLHA];
    const nomesDeDinheiro = deDinheiro.map((f) => f.name);
    const ferramentas = [
      ...DESCRICOES,
      FERRAMENTA_CAPACIDADES,
      ...(anunciaFerramenta(capacidades.financeiro) ? [FERRAMENTA_FINANCEIRA, ...deDinheiro] : []),
      ...(anunciaFerramenta(capacidades.projetos) ? [FERRAMENTA_PROJETO_STATUS] : []),
      ...(anunciaFerramenta(capacidades.tarefas)
        ? [FERRAMENTA_TAREFA_STATUS, FERRAMENTA_NOVA_TAREFA, FERRAMENTA_EDITAR_TAREFA]
        : []),
      ...(anunciaFerramenta(capacidades.leads) ? [FERRAMENTA_NOVO_LEAD, FERRAMENTA_ETAPA_LEAD] : []),
      ...cadastros,
      ...operacoes,
      ...(anunciaFerramenta(capacidades.projetos) || anunciaFerramenta(capacidades.leads) || cadastros.length > 0
        ? [FERRAMENTA_CONFIRMAR]
        : []),
    ];

    const semAutorizacao = [
      ...(capacidades.financeiro === "disponivel" ? [] : [FERRAMENTA_FINANCEIRA.name, ...nomesDeDinheiro]),
      ...(capacidades.projetos === "disponivel" ? [] : [FERRAMENTA_PROJETO_STATUS.name]),
      ...(cadastrosAutorizados.length > 0 ? [] : [NOME_PREPARAR, NOME_BUSCAR]),
      ...ferramentasOperacao(cadastrosAutorizados).length ? [] : nomesDeOperacao,
      ...(capacidades.projetos === "disponivel" || capacidades.leads === "disponivel" || cadastrosAutorizados.length > 0
        ? []
        : [FERRAMENTA_CONFIRMAR.name]),
      ...(capacidades.leads === "disponivel" ? [] : [FERRAMENTA_NOVO_LEAD.name, FERRAMENTA_ETAPA_LEAD.name]),
      ...(capacidades.tarefas === "disponivel"
        ? []
        : [FERRAMENTA_TAREFA_STATUS.name, FERRAMENTA_NOVA_TAREFA.name, FERRAMENTA_EDITAR_TAREFA.name]),
    ];

    const entrada = await lerCorpoMcp(req);
    if (entrada.tipo === "grande") return resposta({ error: "payload_too_large" }, 413);
    const corpo = entrada.corpo;
    // Transporte 2026-07-28: cabeçalho e corpo têm de dizer a mesma coisa.
    if (cabecalhosDivergem(req.headers, corpo))
      return resposta({ jsonrpc: "2.0", id: null, error: { code: -32020, message: "HeaderMismatch" } }, 400);
    const respostas = await processarCorpo(corpo, {
      ferramentas,
      moderno: projetoHabilitado,
      instrucoes:
        "Consulte consultar_capacidades para saber o que este aplicativo pode realizar. " +
        "Não presuma que o conector é apenas de leitura. Use somente as ferramentas anunciadas. " +
        "Status de tarefa e de projeto, criar ou editar tarefa, criar lead ou mudar a etapa dele, e os cadastros de preparar_cadastro: prepare, mostre o que vai mudar, pergunte e só confirme com o sim do usuário. " +
        "Acima de 5 mudanças, tudo que envolve dinheiro, conversões e convites são aprovados na Pilar. " +
        "Para totais, períodos e comparações use consultar_dados (listar_dados_disponiveis mostra fontes e campos). Use só os números devolvidos, diga o critério e avise sobre as lacunas: são registros que ficaram fora da conta por falta de dado. " +
        "Nunca afirme que um pedido pendente foi executado. Consulte buscar_projetos para resolver nomes ou códigos antes de preparar uma mudança.",
      async executar(nome, argumentos, protocolo) {
        if (bloqueio && ferramentas.some((d) => d.name === nome)) return resultadoErro(bloqueio);
        // Cada chamada conta, inclusive quando o cliente envia várias no mesmo POST.
        const limiteFerramenta = await checkDbRateLimit(admin, {
          bucket: "mcp-tool",
          key: `uid:${user.id}`,
          max: CHAMADAS_POR_MINUTO,
          windowSeconds: 60,
        });
        if (!limiteFerramenta.allowed)
          return resultadoErro("Limite de consultas atingido ou serviço indisponível. Tente novamente em instantes.");
        const inicio = Date.now();
        const resultado =
          nomesDeDinheiro.includes(nome)
            ? capacidades.financeiro === "disponivel"
              ? await executarOperacaoFinanceira(
                  admin,
                  { empresaId, usuarioId: user.id, clientId, sessionId },
                  nome,
                  argumentos
                )
              : resultadoErro(recusa(capacidades.financeiro, "Financeiro"))
            : nomesDeOperacao.includes(nome)
            ? await executarOperacao(
                admin,
                { empresaId, usuarioId: user.id, clientId, sessionId },
                cadastrosAutorizados,
                nome,
                argumentos
              )
            : (nome === NOME_PREPARAR || nome === NOME_BUSCAR) && cadastros.length > 0
            ? await executarCadastro(
                admin,
                { empresaId, usuarioId: user.id, clientId, sessionId },
                cadastrosAutorizados,
                nome,
                argumentos
              )
            : nome === FERRAMENTA_NOVO_LEAD.name || nome === FERRAMENTA_ETAPA_LEAD.name
              ? capacidades.leads === "disponivel"
                ? await executarPreparacaoLead(
                    comoUsuario,
                    admin,
                    { empresaId, usuarioId: user.id, clientId, sessionId },
                    nome,
                    argumentos
                  )
                : resultadoErro(recusa(capacidades.leads, "Leads"))
              : nome === FERRAMENTA_NOVA_TAREFA.name || nome === FERRAMENTA_EDITAR_TAREFA.name
                ? capacidades.tarefas === "disponivel"
                  ? await executarPreparacaoEdicaoTarefa(
                      comoUsuario,
                      admin,
                      { empresaId, usuarioId: user.id, clientId, sessionId },
                      nome,
                      argumentos
                    )
                  : resultadoErro(recusa(capacidades.tarefas, "Tarefas"))
                : nome === FERRAMENTA_CONFIRMAR.name
                  ? await executarConfirmacao(
                      admin,
                      { empresaId, usuarioId: user.id, clientId, sessionId },
                      {
                        tarefa: capacidades.tarefas === "disponivel",
                        projeto: capacidades.projetos === "disponivel",
                        lead: capacidades.leads === "disponivel",
                        cadastro: cadastrosAutorizados.length > 0,
                      },
                      argumentos,
                      protocolo && { protocolo, segredo: SUPABASE_SERVICE_ROLE_KEY }
                    )
                  : nome === FERRAMENTA_FINANCEIRA.name
                    ? capacidades.financeiro === "disponivel"
                      ? await executarPreparacaoFinanceira(
                          comoUsuario,
                          admin,
                          { empresaId, usuarioId: user.id, clientId, sessionId },
                          argumentos
                        )
                      : resultadoErro(recusa(capacidades.financeiro, "Financeiro"))
                    : nome === FERRAMENTA_TAREFA_STATUS.name
                      ? capacidades.tarefas === "disponivel"
                        ? await executarPreparacaoTarefaStatus(
                            comoUsuario,
                            admin,
                            { empresaId, usuarioId: user.id, clientId, sessionId },
                            argumentos
                          )
                        : resultadoErro(recusa(capacidades.tarefas, "Tarefas"))
                      : nome === FERRAMENTA_PROJETO_STATUS.name
                        ? capacidades.projetos === "disponivel"
                          ? await executarPreparacaoProjetoStatus(
                              comoUsuario,
                              admin,
                              { empresaId, usuarioId: user.id, clientId, sessionId },
                              argumentos
                            )
                          : resultadoErro(recusa(capacidades.projetos, "Projetos"))
                        : nome === FERRAMENTA_CAPACIDADES.name
                          ? Object.keys(argumentos).length === 0
                            ? resultadoOk({
                                consultas: DESCRICOES.map((d) => d.name),
                                preparacao: capacidades,
                                sem_acesso: [...bloqueadas].map((a) => NOME_DA_AREA[a]),
                                ferramentas_disponiveis: ferramentas
                                  .map((d) => d.name)
                                  .filter((n) => !semAutorizacao.includes(n)),
                                orientacao:
                                  "Autorize o aplicativo em Configurações > Integrações > Apps de IA. Status, tarefas, leads e cadastros se confirmam na conversa (até 5); o restante, na aba Pendências. Se a operação estiver desativada no ambiente, ela não pode ser autorizada pelo agente.",
                              })
                            : resultadoErro("Esta ferramenta não recebe argumentos.")
                          : await executarFerramenta(comoUsuario, nome, argumentos, bloqueadas);
        // Trilha de auditoria: quem, de qual app, qual ferramenta. Os argumentos ficam de fora
        // (podem ter nome de cliente) e o resultado também.
        log.info("ferramenta chamada", {
          ferramenta: nome,
          user_id: user.id,
          empresa_id: empresaId,
          client_id: clientId,
          erro: !!resultado && "isError" in resultado && resultado.isError === true,
          perguntou_ao_usuario: !!resultado && "resultType" in resultado,
          ms: Date.now() - inicio,
        });
        return resultado;
      },
    });

    // Só notificação: 202 sem corpo, como pede o transporte Streamable HTTP.
    if (respostas === null) return resposta(null, 202);
    return resposta(respostas, 200);
  })
);
