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
import { conferirSaida, SaidaSchema } from "./esquema.ts";
import { mensagemDoUsuario, promptDoSistema } from "./prompt.ts";

const TIPO = "ata-analisar";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// SPEC 187: lê a ata de um projeto e guarda sugestões com o trecho que as sustenta. Não cria apontamento: isso é
// decisão da coordenação, na tela. Falha não grava nada.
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

      const corpo = (await req.json().catch(() => null)) as { ata_id?: unknown } | null;
      const ataId = typeof corpo?.ata_id === "string" && UUID.test(corpo.ata_id) ? corpo.ata_id : null;
      if (!ataId) return jsonResponse({ error: "Ata inválida" }, 400, req);

      const { data: podeEditar } = await authClient.rpc("user_has_feature", {
        p_feature: "projetos",
        p_min_level: "editor",
      });
      // Tudo é lido com o token de quem pediu: a RLS separa as empresas.
      const { data: ata } = await authClient
        .from("projeto_atas")
        .select("id, empresa_id, projeto_id, titulo, data, texto")
        .eq("id", ataId)
        .maybeSingle();
      if (podeEditar !== true || !ata) return jsonResponse({ error: "Ata não encontrada" }, 403, req);
      const empresaId = ata.empresa_id as string;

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

      const [disciplinas, pessoas, apontamentos] = await Promise.all([
        authClient.from("projeto_disciplinas").select("id, nome").eq("projeto_id", ata.projeto_id).order("nome"),
        authClient.from("pessoas").select("id, nome").is("deleted_at", null).order("nome").limit(200),
        authClient
          .from("apontamentos")
          .select("id, numero, titulo")
          .eq("projeto_id", ata.projeto_id)
          .not("situacao", "in", "(resolvido,cancelado)")
          .order("numero", { ascending: false })
          .limit(100),
      ]);
      const erroLeitura = disciplinas.error ?? pessoas.error ?? apontamentos.error;
      if (erroLeitura) throw erroLeitura;
      const ref = {
        disciplinas: disciplinas.data ?? [],
        pessoas: pessoas.data ?? [],
        apontamentos: apontamentos.data ?? [],
      };

      const resultado = await callGeminiStructured(
        {
          systemPrompt: promptDoSistema(ref, ata.data),
          userMessage: mensagemDoUsuario(ata.texto),
          empresaId,
          tipo: TIPO,
        },
        SaidaSchema,
        { maxRetries: 1, maxOutputTokens: 8192 }
      );
      const itens = conferirSaida(SaidaSchema.parse(resultado.data), ata.texto, ref);

      const runId = await recordAgentRun(
        adminClient,
        // O texto da ata é dado pessoal: fica só na tabela da ata, que a coordenação pode apagar.
        { systemPrompt: "", userMessage: `Ata ${ata.id}`, empresaId, tipo: TIPO },
        {
          conteudo: { ata_id: ata.id, itens: itens.length },
          resumo: `Ata analisada: ${itens.length} item(ns)`,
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

      const { data: gravados, error: erroGravar } = await adminClient.rpc("ata_itens_gravar", {
        p_ata: ata.id,
        p_itens: itens,
      });
      if (erroGravar) throw erroGravar;
      return jsonResponse({ itens: gravados }, 200, req);
    } catch (err) {
      // Tipo fechado, sem o texto bruto do provedor (ADR 0054).
      return await respostaDeErroIa(err, getCorsHeaders(req), TIPO);
    }
  })
);
