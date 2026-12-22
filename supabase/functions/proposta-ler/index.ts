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
import { decodificarBase64 } from "../_shared/midia-base64.ts";
import { conferir, EntradaSchema, MAX_BYTES, promptDoSistema, SaidaSchema } from "./esquema.ts";

const TIPO = "proposta-ler";

// SPEC 202: lê uma proposta (PDF ou foto) e devolve os dados do projeto para a pessoa conferir. Não guarda o arquivo e
// não cria nada: quem cria o projeto é a pessoa, no aplicativo.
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
        p_feature: "projetos",
        p_min_level: "editor",
      });
      const { data: perfil } = await authClient.from("profiles").select("empresa_id").eq("id", user.id).single();
      if (podeEditar !== true || !perfil?.empresa_id) {
        return jsonResponse({ error: "Você não tem permissão para criar projeto" }, 403, req);
      }
      const empresaId = perfil.empresa_id as string;

      const entrada = EntradaSchema.safeParse(await req.json().catch(() => null));
      if (!entrada.success) return jsonResponse({ error: "Envie uma foto ou um PDF da proposta" }, 400, req);
      const arquivo = decodificarBase64(entrada.data.arquivo_base64, MAX_BYTES, "Arquivo");
      if (!arquivo.ok) return jsonResponse({ error: arquivo.erro }, arquivo.status, req);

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

      // Lidas com o token de quem pediu: a RLS separa as empresas.
      const { data: disciplinas, error: erroLeitura } = await authClient
        .from("disciplinas")
        .select("nome")
        .order("nome")
        .limit(100);
      if (erroLeitura) throw erroLeitura;

      const resultado = await callGeminiStructured(
        {
          systemPrompt: promptDoSistema(
            (disciplinas ?? []).map((d) => d.nome as string),
            new Date().toISOString().slice(0, 10)
          ),
          userMessage: "Leia esta proposta.",
          empresaId,
          tipo: TIPO,
          files: [{ mimeType: entrada.data.mime_type, dataBase64: entrada.data.arquivo_base64 }],
        },
        SaidaSchema,
        { maxRetries: 1, maxOutputTokens: 2048 }
      );
      const saida = SaidaSchema.parse(resultado.data);

      const runId = await recordAgentRun(
        adminClient,
        // Nem o arquivo nem o que foi lido ficam no registro: só que houve uma leitura.
        { systemPrompt: "", userMessage: "Leitura de proposta", empresaId, tipo: TIPO },
        {
          conteudo: { reconhecido: saida.eh_proposta },
          resumo: saida.eh_proposta ? "Proposta lida" : "Arquivo não é uma proposta",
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

      return jsonResponse({ lido: saida.eh_proposta ? conferir(saida) : null }, 200, req);
    } catch (err) {
      // Tipo fechado, sem o texto bruto do provedor (ADR 0054).
      return await respostaDeErroIa(err, getCorsHeaders(req), TIPO);
    }
  })
);
