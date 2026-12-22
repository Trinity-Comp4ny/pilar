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
import { conferirSaida, EntradaSchema, SaidaSchema } from "./esquema.ts";
import { mensagemDoUsuario, promptDoSistema } from "./prompt.ts";

const TIPO = "proposta-rascunho";

type Etapa = { nome?: unknown; disciplinas?: unknown };
/** Fluxo antigo guarda a disciplina dentro da etapa, como texto ou objeto; o atual, direto na lista. */
const nomesDoFluxo = (etapas: Etapa[]): string[] =>
  etapas.flatMap((e) => {
    const lista: unknown[] = Array.isArray(e?.disciplinas) ? e.disciplinas : [e?.nome];
    return lista
      .map((d) => (typeof d === "string" ? d : (d as Etapa | null)?.nome))
      .filter((n): n is string => typeof n === "string" && !!n.trim());
  });

// SPEC 207: separa o briefing em itens de escopo, cada um com o trecho que o sustenta. Não grava nada na proposta e
// nunca devolve preço nem prazo: quem monta a proposta é a pessoa, no aplicativo.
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

      const { data: podeEditar } = await authClient.rpc("user_has_feature", {
        p_feature: "propostas",
        p_min_level: "editor",
      });
      const { data: perfil } = await authClient.from("profiles").select("empresa_id").eq("id", user.id).single();
      if (podeEditar !== true || !perfil?.empresa_id) {
        return jsonResponse({ error: "Você não tem permissão para editar propostas" }, 403, req);
      }
      const empresaId = perfil.empresa_id as string;

      const entrada = EntradaSchema.safeParse(await req.json().catch(() => null));
      if (!entrada.success)
        return jsonResponse({ error: "Escreva o que o cliente pediu, em até 12 mil letras" }, 400, req);
      const { briefing, fluxo_id } = entrada.data;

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

      // Lidos com o token de quem pediu: a RLS separa as empresas.
      const [disciplinas, fluxo] = await Promise.all([
        authClient.from("disciplinas").select("nome").order("nome").limit(100),
        fluxo_id
          ? authClient.from("fluxos_disciplinas").select("etapas").eq("id", fluxo_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      const erroLeitura = disciplinas.error ?? fluxo.error;
      if (erroLeitura) throw erroLeitura;
      const etapas = Array.isArray(fluxo.data?.etapas) ? (fluxo.data.etapas as Etapa[]) : [];
      const conhecidas = [
        ...new Set([...nomesDoFluxo(etapas), ...(disciplinas.data ?? []).map((d) => d.nome as string)]),
      ];

      const resultado = await callGeminiStructured(
        {
          systemPrompt: promptDoSistema(conhecidas),
          userMessage: mensagemDoUsuario(briefing),
          empresaId,
          tipo: TIPO,
        },
        SaidaSchema,
        { maxRetries: 1, maxOutputTokens: 4096 }
      );
      const rascunho = conferirSaida(SaidaSchema.parse(resultado.data), briefing, conhecidas);

      const runId = await recordAgentRun(
        adminClient,
        // O texto do briefing não fica no registro: só que houve uma leitura e quantos itens saíram.
        { systemPrompt: "", userMessage: "Rascunho de escopo", empresaId, tipo: TIPO },
        {
          conteudo: { itens: rascunho.itens.length },
          resumo: `Rascunho de escopo: ${rascunho.itens.length} item(ns)`,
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

      return jsonResponse(rascunho, 200, req);
    } catch (err) {
      // Tipo fechado, sem o texto bruto do provedor (ADR 0054).
      return await respostaDeErroIa(err, getCorsHeaders(req), TIPO);
    }
  })
);
