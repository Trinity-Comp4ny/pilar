import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withSentry } from "../_shared/sentry.ts";
import { jsonResponse, optionsResponse, safeErrorResponse } from "../_shared/cors.ts";
import { checkDbRateLimit, getClientKey, limitarOuResponder } from "../_shared/db-rate-limit.ts";
import { gerarConviteToken } from "../_shared/convite-token.ts";
import { origemDaEntradaExterna } from "../_shared/entradas-externas.ts";
import { sendEmail, templateNovaSenhaConvidado } from "../_shared/email/index.ts";
import { createLogger } from "../_shared/logger.ts";
import { lerJson } from "../_shared/schemas.ts";
import { type EntradaEsqueci, lerEntrada } from "./entrada.ts";

// "Esqueci a senha" do Portal do Cliente e do Pilar Campo. Público e sem login.
// Três regras:
//  1. a resposta é sempre a mesma, exista a conta ou não (não revela quem tem acesso);
//  2. a senha atual continua valendo até a pessoa usar o link, para ninguém
//     derrubar o acesso de outro só sabendo o e-mail;
//  3. limite por IP e por e-mail, para não virar disparador de spam.

const log = createLogger("convidado-esqueci-senha");

const VALIDADE_MS = 60 * 60 * 1000;

const PRODUTOS = {
  portal: { tabela: "cliente_portal_accounts", nome: "Portal do Cliente", caminho: "/cliente/convite" },
  campo: { tabela: "campo_accounts", nome: "Pilar Campo", caminho: "/campo/convite" },
} as const;

async function enviarLinks(svc: SupabaseClient, { produto, email }: EntradaEsqueci) {
  const { tabela, nome: nomeProduto, caminho } = PRODUTOS[produto];

  // No portal o mesmo e-mail pode ter acesso em mais de um escritório: um link para cada.
  const { data: contas, error } = await svc
    .from(tabela)
    .select("id, nome, empresa_id")
    .eq("email", email)
    .eq("ativo", true)
    .limit(5);
  if (error) {
    log.error("busca de conta falhou", error, { produto });
    return;
  }

  for (const conta of contas ?? []) {
    const { data: empresa } = await svc.from("empresas").select("nome, email").eq("id", conta.empresa_id).maybeSingle();
    const { token, hash } = await gerarConviteToken();
    const link = `${origemDaEntradaExterna(produto)}${caminho}?token=${encodeURIComponent(token)}&motivo=senha`;

    // E-mail antes de gravar: se o envio falhar, um convite pendente continua valendo.
    try {
      await sendEmail({
        classe: "escritorio",
        tipo: `${produto}_esqueci_senha`,
        to: email,
        empresa: { id: conta.empresa_id, nome: empresa?.nome ?? "Seu escritório", email: empresa?.email },
        ...templateNovaSenhaConvidado({
          nome: conta.nome,
          produto: nomeProduto,
          link,
          empresaNome: empresa?.nome,
        }),
      });
    } catch (erroEnvio) {
      log.error("envio do link falhou", erroEnvio, { produto, account_id: conta.id });
      continue;
    }

    const { error: erroGravar } = await svc
      .from(tabela)
      .update({ convite_token_hash: hash, convite_expira_em: new Date(Date.now() + VALIDADE_MS).toISOString() })
      .eq("id", conta.id)
      .eq("ativo", true);
    if (erroGravar) log.error("gravação do link falhou", erroGravar, { produto, account_id: conta.id });
  }
}

serve(
  withSentry("convidado-esqueci-senha", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);
    if (req.method !== "POST") return safeErrorResponse(405, "Method not allowed", req);

    const entrada = lerEntrada(await lerJson(req).catch(() => null));
    if (!entrada) return safeErrorResponse(400, "Informe um e-mail válido", req);

    const svc = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    const bloqueio = await limitarOuResponder(svc, req, {
      bucket: "convidado_esqueci_senha_ip",
      key: getClientKey(req),
      max: 10,
      windowSeconds: 900,
    });
    if (bloqueio) return bloqueio;

    // Estouro por e-mail responde igual ao sucesso, só não envia.
    const porEmail = await checkDbRateLimit(svc, {
      bucket: "convidado_esqueci_senha_email",
      key: `${entrada.produto}:${entrada.email}`,
      max: 3,
      windowSeconds: 3600,
    });

    if (porEmail.allowed) {
      // Em segundo plano: o tempo de resposta também não revela se a conta existe.
      const tarefa = enviarLinks(svc, entrada).catch((erro) => log.error("falha inesperada", erro, {}));
      const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
      if (runtime) runtime.waitUntil(tarefa);
      else await tarefa;
    }

    return jsonResponse({ ok: true }, 200, req);
  })
);
