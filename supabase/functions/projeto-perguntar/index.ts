import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withSentry } from "../_shared/sentry.ts";
import { getCorsHeaders, jsonResponse, optionsResponse, recusarAppExterno } from "../_shared/cors.ts";
import {
  callGeminiStructured,
  checkRateLimit,
  createAdminClient,
  createAuthClient,
  debitarTokens,
  mensagemBloqueioTokens,
  modeloEmUso,
  recordAgentRun,
  respostaDeErroIa,
  verificarTokens,
} from "../_shared/ai-client.ts";
import { escolherFontes, montarFontes, type Registros } from "./fontes.ts";
import { conferirResposta, mensagem, PROMPT, SaidaSchema } from "./resposta.ts";

const TIPO = "projeto-perguntar";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Cliente = ReturnType<typeof createAuthClient>;

/** Tudo com o token de quem pergunta: a RLS decide o que entra. Valor em dinheiro fica de fora. */
async function lerRegistros(cliente: Cliente, projeto: string): Promise<Registros> {
  const [disciplinas, atas, documentos, apontamentos, escopos] = await Promise.all([
    cliente
      .from("projeto_disciplinas")
      .select("id, nome, status, data_inicio, data_fim, descricao, observacoes")
      .eq("projeto_id", projeto),
    cliente
      .from("projeto_atas")
      .select("id, titulo, data, texto")
      .eq("projeto_id", projeto)
      .order("data", { ascending: false })
      .limit(40),
    cliente
      .from("documentos")
      .select("id, codigo, titulo, disciplina_id, documento_versoes(revisao, situacao, descricao, motivo, criada_em)")
      .eq("projeto_id", projeto)
      .limit(300),
    cliente
      .from("apontamentos")
      .select(
        "id, numero, titulo, descricao, situacao, local, evidencia, prazo, criado_em, pessoas(nome), apontamento_disciplinas(disciplina_id), apontamento_eventos(comentario)"
      )
      .eq("projeto_id", projeto)
      .order("numero", { ascending: false })
      .limit(200),
    cliente
      .from("escopos")
      .select(
        "id, descricao, tipo, status, justificativa, impacto_prazo_dias, created_at, escopo_itens(descricao, disciplina)"
      )
      .eq("projeto_id", projeto)
      .is("deleted_at", null)
      .limit(100),
  ]);
  const erro = disciplinas.error ?? atas.error ?? documentos.error ?? apontamentos.error ?? escopos.error;
  if (erro) throw erro;
  const nomes = new Map((disciplinas.data ?? []).map((d) => [d.id as string, d.nome as string]));
  return {
    atas: atas.data ?? [],
    documentos: (documentos.data ?? []).map((d) => ({
      id: d.id,
      codigo: d.codigo,
      titulo: d.titulo,
      disciplina: nomes.get(d.disciplina_id) ?? null,
      versoes: d.documento_versoes ?? [],
    })),
    apontamentos: (apontamentos.data ?? []).map((a) => ({
      ...a,
      // O join de muitos para um volta como objeto; o tipo gerado aqui supõe lista.
      responsavel: (a.pessoas as unknown as { nome: string } | null)?.nome ?? null,
      disciplinas: (a.apontamento_disciplinas ?? []).flatMap((x) => nomes.get(x.disciplina_id) ?? []),
      comentarios: (a.apontamento_eventos ?? []).flatMap((e) => e.comentario ?? []),
    })),
    escopos: (escopos.data ?? []).map((e) => ({
      id: e.id,
      descricao: e.descricao,
      tipo: e.tipo,
      status: e.status,
      motivo: e.justificativa,
      prazo_dias: e.impacto_prazo_dias,
      criado_em: e.created_at,
      itens: (e.escopo_itens ?? []).map((i) => [i.disciplina, i.descricao].filter(Boolean).join(": ")),
    })),
    disciplinas: (disciplinas.data ?? []).map((d) => ({
      id: d.id,
      nome: d.nome,
      status: d.status,
      inicio: d.data_inicio,
      fim: d.data_fim,
      descricao: d.descricao,
      observacoes: d.observacoes,
    })),
  };
}

// SPEC 189: responde só com o que está registrado no projeto e com o trecho da fonte. Não grava pergunta nem resposta.
serve(
  withSentry(TIPO, async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);

    try {
      const authClient = createAuthClient(req);
      const adminClient = createAdminClient();

      const {
        data: { user },
        error: userError,
      } = await authClient.auth.getUser();
      if (userError || !user) return jsonResponse({ error: "Não autenticado" }, 401, req);
      // Token de app externo (ChatGPT, Claude) é só leitura e só pelo conector (SPEC 151).
      const appExterno = recusarAppExterno(req);
      if (appExterno) return appExterno;

      const corpo = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      const projetoId = typeof corpo?.projeto_id === "string" && UUID.test(corpo.projeto_id) ? corpo.projeto_id : null;
      const pergunta = typeof corpo?.pergunta === "string" ? corpo.pergunta.trim().slice(0, 500) : "";
      if (!projetoId || pergunta.length < 5) return jsonResponse({ error: "Escreva a pergunta" }, 400, req);

      const { data: podeVer } = await authClient.rpc("user_has_feature", {
        p_feature: "projetos",
        p_min_level: "viewer",
      });
      const { data: projeto } = await authClient
        .from("projetos")
        .select("id, empresa_id")
        .eq("id", projetoId)
        .is("deleted_at", null)
        .maybeSingle();
      if (podeVer !== true || !projeto) return jsonResponse({ error: "Projeto não encontrado" }, 403, req);
      const empresaId = projeto.empresa_id as string;

      if (!(await checkRateLimit(adminClient, empresaId))) {
        return jsonResponse(
          { error: "Muitas chamadas de IA em sequência. Aguarde um minuto e tente de novo." },
          429,
          req
        );
      }
      const gate = await verificarTokens(adminClient, empresaId, user.id);
      if (!gate.ok && gate.motivo) {
        return jsonResponse({ error: mensagemBloqueioTokens(gate.motivo), motivo: gate.motivo }, 402, req);
      }

      const todas = montarFontes(await lerRegistros(authClient, projetoId), corpo?.incluir_obsoletos === true);
      const fontes = escolherFontes(todas, pergunta);
      const alcance = { consultadas: fontes.length, total: todas.length };
      // Sem nada registrado não há o que perguntar à IA, nem crédito a gastar.
      if (fontes.length === 0) return jsonResponse({ resposta: null, citacoes: [], ...alcance }, 200, req);

      const resultado = await callGeminiStructured(
        { systemPrompt: PROMPT, userMessage: mensagem(pergunta, fontes), empresaId, tipo: TIPO },
        SaidaSchema,
        { maxRetries: 1, maxOutputTokens: 4096 }
      );
      const conferida = conferirResposta(SaidaSchema.parse(resultado.data), fontes);

      const runId = await recordAgentRun(
        adminClient,
        // Pergunta e trechos podem ter dado pessoal: o registro de uso guarda só o projeto e as contagens.
        { systemPrompt: "", userMessage: `Projeto ${projetoId}`, empresaId, tipo: TIPO },
        {
          conteudo: { projeto_id: projetoId, fontes: fontes.length, citacoes: conferida.citacoes.length },
          resumo: conferida.resposta
            ? `Pergunta respondida com ${conferida.citacoes.length} trecho(s)`
            : "Sem registro",
          tokensEntrada: resultado.tokensEntrada,
          tokensSaida: resultado.tokensSaida,
        },
        user.id
      );
      await debitarTokens(adminClient, {
        empresaId,
        userId: user.id,
        agentKey: TIPO,
        agentRunId: runId,
        model: modeloEmUso(TIPO),
        tokensInput: resultado.tokensEntrada,
        tokensOutput: resultado.tokensSaida,
        idempotencyKey: crypto.randomUUID(),
        calls: resultado.attempts,
      });
      return jsonResponse({ ...conferida, ...alcance }, 200, req);
    } catch (err) {
      // Tipo fechado, sem o texto bruto do provedor (ADR 0054).
      return await respostaDeErroIa(err, getCorsHeaders(req), TIPO);
    }
  })
);
