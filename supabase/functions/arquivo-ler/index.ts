import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withSentry } from "../_shared/sentry.ts";
import { getCorsHeaders, jsonResponse, optionsResponse, recusarAppExterno } from "../_shared/cors.ts";
import { contaBloqueada } from "../_shared/conta-bloqueada.ts";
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
import { EntradaSchema, MAX_BYTES, PROMPT, SaidaSchema } from "./esquema.ts";

const TIPO = "arquivo-ler";

// SPEC 225: transcreve a foto ou o PDF escaneado que a pessoa mandou no chat. O texto volta para a aba dela e segue
// com as perguntas; nem o arquivo nem a transcrição ficam guardados aqui.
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

      if (await contaBloqueada(authClient, user.id)) return jsonResponse({ error: "Acesso suspenso" }, 403, req);
      const { data: perfil } = await authClient.from("profiles").select("empresa_id").eq("id", user.id).single();
      if (!perfil?.empresa_id) return jsonResponse({ error: "Perfil não encontrado" }, 403, req);
      const empresaId = perfil.empresa_id as string;

      const entrada = EntradaSchema.safeParse(await req.json().catch(() => null));
      if (!entrada.success) return jsonResponse({ error: "Envie uma foto ou um PDF" }, 400, req);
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

      const resultado = await callGeminiStructured(
        {
          systemPrompt: PROMPT,
          userMessage: "Transcreva este arquivo.",
          empresaId,
          tipo: TIPO,
          files: [{ mimeType: entrada.data.mime_type, dataBase64: entrada.data.arquivo_base64 }],
        },
        SaidaSchema,
        { maxRetries: 1, maxOutputTokens: 8192 }
      );
      const saida = SaidaSchema.parse(resultado.data);

      const runId = await recordAgentRun(
        adminClient,
        // Nem o arquivo nem o texto ficam no registro: só que houve uma leitura.
        { systemPrompt: "", userMessage: "Leitura de arquivo do chat", empresaId, tipo: TIPO },
        {
          conteudo: { legivel: saida.texto.length > 0 },
          resumo: saida.texto ? "Arquivo lido" : "Arquivo sem texto legível",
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

      return jsonResponse({ texto: saida.texto, cortado: saida.cortado === true }, 200, req);
    } catch (err) {
      // Tipo fechado, sem o texto bruto do provedor (ADR 0054).
      return await respostaDeErroIa(err, getCorsHeaders(req), TIPO);
    }
  })
);
