/**
 * Saída única de e-mail da Pilar (ADR 0039). Resend via fetch, retry com backoff,
 * text/plain automático, Idempotency-Key, remetente por classe, registro em
 * `email_envios` e recusa de endereço suprimido ou de domínio reservado.
 *
 * Classes:
 * - "plataforma": Pilar → usuário da Pilar (auth, trial, LGPD, notificação).
 * - "escritorio": escritório → cliente final, via Pilar (cobrança, proposta, portal).
 *   Exige `empresa`; `from` vira "<Empresa> via Pilar", `replyTo` vira o e-mail da empresa.
 *
 * Falha alta: sem RESEND_API_KEY lança erro, a menos que EMAIL_DRY_RUN=true (só .env local).
 *
 * O log é best-effort: falha ao gravar em `email_envios` nunca impede o envio nem
 * derruba a função que chamou (um e-mail que sai sem linha de log é ruim; um
 * e-mail que não sai porque o log falhou é pior).
 */

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

import { BRAND } from "./brand.ts";
import { htmlToText } from "./html.ts";
import { fetchComTempo } from "../http.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const DRY_RUN = (Deno.env.get("EMAIL_DRY_RUN") ?? "false") === "true";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MAX_RETRIES = 3;

/**
 * Staging e produção usam a mesma conta do Resend, e a Idempotency-Key vale por conta.
 * Sem separar por ambiente, o mesmo job nos dois (ex.: resumo do dia às 07:10 para o
 * mesmo ultra_admin) disputa a chave: quem chega segundo leva 409 "corpo diferente" e
 * o e-mail não sai. O ref do projeto (subdomínio do SUPABASE_URL) separa os dois.
 */
export function chaveIdempotencia(chave: string, supabaseUrl = Deno.env.get("SUPABASE_URL") ?? ""): string {
  let ambiente = "local";
  try {
    ambiente = new URL(supabaseUrl).hostname.split(".")[0] || "local";
  } catch {
    // URL ausente ou inválida (teste, dev): fica "local"
  }
  return `${ambiente}:${chave}`.slice(0, 256);
}
const BASE_DELAY_MS = 500;

export type EmailClasse = "plataforma" | "escritorio";

/** Para que serve o e-mail da plataforma; decide o remetente (BRAND.remetentes). */
export type EmailFinalidade = "autenticacao" | "notificacao" | "cobranca" | "suporte";

export interface EmailEmpresa {
  id?: string;
  nome: string;
  email?: string | null;
}

export interface SendEmailInput {
  classe: EmailClasse;
  /** Identificador estável do e-mail (ex.: "auth_recovery", "cobranca_lembrete"). Vira tag e vai para o log. */
  tipo: string;
  to: string | string[];
  subject: string;
  html: string;
  /** Versão texto. Gerada do HTML quando omitida. */
  text?: string;
  /** Sobrescreve o reply-to calculado pela classe. */
  replyTo?: string;
  /** Só classe plataforma. Omitida, sai de `tipo` (prefixo auth_ = autenticacao; notificacao_ e aviso_ = notificacao). */
  finalidade?: EmailFinalidade;
  /** Obrigatório na classe "escritorio". */
  empresa?: EmailEmpresa;
  /** Item do domínio a que este e-mail se refere, para auditoria. */
  referencia?: { tipo: string; id?: string | null };
  /** Chave natural pra não duplicar (ex.: "fatura-<id>-lembrete-2026-09-04"). Sem ela, uma por chamada. */
  idempotencyKey?: string;
  attachments?: { filename: string; content: string }[];
}

export type SendEmailResult =
  | { ok: true; resendId: string | null; envioId: string | null }
  | { ok: false; skipped: "suprimido" | "dry_run" | "duplicado"; envioId: string | null };

/**
 * O Resend devolve 409 `invalid_idempotent_request` quando a mesma Idempotency-Key já foi usada nas
 * últimas 24h com outro corpo. A chave existe para garantir "um e-mail por evento": se ela já foi
 * usada, o e-mail daquele evento já saiu, então não é falha de envio (nem merece alerta no Sentry).
 */
export function ehConflitoDeIdempotencia(status: number, corpo: string): boolean {
  return status === 409 && corpo.includes("invalid_idempotent_request");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Domínios que não existem por definição (RFC 2606 e 6761). Seed e E2E usam esses
 * endereços no staging: mandar de verdade só gera bounce na reputação da conta e
 * gasta a cota do Resend.
 */
export function ehDominioReservado(email: string): boolean {
  const dominio = email
    .slice(email.lastIndexOf("@") + 1)
    .toLowerCase()
    .replace(/[>.]+$/, "");
  return /(^|\.)(test|example|invalid|localhost|example\.(com|net|org))$/.test(dominio);
}

/** Extrai o endereço de "Nome <endereco>" (ou devolve a string se já for só endereço). */
export function fromAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim();
}

/** Display name sem caracteres que quebram o header. */
function safeDisplayName(nome: string): string {
  return (
    nome
      .replace(/["<>\r\n]/g, "")
      .trim()
      .slice(0, 60) || BRAND.nome
  );
}

/** Finalidade pelo `tipo` do e-mail; o que não casa fica em autenticacao (o remetente padrão). */
export function finalidadeDoTipo(tipo: string): EmailFinalidade {
  if (tipo.startsWith("notificacao_") || tipo.startsWith("aviso_")) return "notificacao";
  return "autenticacao";
}

export function resolveFrom(
  input: Pick<SendEmailInput, "classe" | "empresa"> & Partial<Pick<SendEmailInput, "tipo" | "finalidade">>
): string {
  if (input.classe === "escritorio" && input.empresa?.nome) {
    return `"${safeDisplayName(input.empresa.nome)} via ${BRAND.nome}" <${fromAddress(BRAND.from)}>`;
  }
  const finalidade = input.finalidade ?? finalidadeDoTipo(input.tipo ?? "");
  return BRAND.remetentes[finalidade] ?? BRAND.from;
}

export function resolveReplyTo(input: Pick<SendEmailInput, "classe" | "empresa" | "replyTo">): string | undefined {
  if (input.replyTo) return input.replyTo;
  if (input.classe === "escritorio" && input.empresa?.email) return input.empresa.email;
  return BRAND.replyTo || undefined;
}

/** Tags do Resend só aceitam ASCII letras, números, _ e -. */
function tagValue(v: string): string {
  return v.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256);
}

// ---------------------------------------------------------------------------
// Registro em email_envios (service role; RLS não se aplica)
// ---------------------------------------------------------------------------

let logClient: SupabaseClient | null | undefined;

function getLogClient(): SupabaseClient | null {
  if (logClient !== undefined) return logClient;
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  logClient = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  if (!logClient) console.warn("[email] sem SUPABASE_SERVICE_ROLE_KEY: envio não será registrado em email_envios");
  return logClient;
}

interface LogRow {
  empresa_id: string | null;
  classe: EmailClasse;
  tipo: string;
  destinatario: string;
  assunto: string;
  status: string;
  erro?: string | null;
  resend_id?: string | null;
  referencia_tipo?: string | null;
  referencia_id?: string | null;
  idempotency_key?: string | null;
}

async function logInsert(row: LogRow): Promise<string | null> {
  const db = getLogClient();
  if (!db) return null;
  const { data, error } = await db.from("email_envios").insert(row).select("id").single();
  if (error) {
    console.error(`[email] falha ao registrar envio (${row.tipo}): ${error.message}`);
    return null;
  }
  return (data as { id: string } | null)?.id ?? null;
}

async function logUpdate(id: string | null, patch: Record<string, unknown>): Promise<void> {
  if (!id) return;
  const db = getLogClient();
  if (!db) return;
  const { error } = await db.from("email_envios").update(patch).eq("id", id);
  if (error) console.error(`[email] falha ao atualizar registro de envio: ${error.message}`);
}

/** Endereços suprimidos (bounce duro ou reclamação). Nunca recebem de novo. */
async function suprimidos(destinos: string[]): Promise<Set<string>> {
  const db = getLogClient();
  if (!db) return new Set();
  const { data, error } = await db
    .from("email_supressoes")
    .select("email")
    .in(
      "email",
      destinos.map((d) => d.toLowerCase())
    );
  if (error) {
    console.error(`[email] falha ao consultar supressões: ${error.message}`);
    return new Set();
  }
  return new Set(((data ?? []) as { email: string }[]).map((r) => r.email.toLowerCase()));
}

// ---------------------------------------------------------------------------
// Envio
// ---------------------------------------------------------------------------

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  if (input.classe === "escritorio" && !input.empresa) {
    throw new Error("[email] classe 'escritorio' exige `empresa`");
  }

  const todos = (Array.isArray(input.to) ? input.to : [input.to]).map((e) => e.trim()).filter(Boolean);
  if (todos.length === 0) throw new Error("[email] nenhum destinatário");

  const reais = todos.filter((e) => !ehDominioReservado(e));
  const bloqueados = reais.length ? await suprimidos(reais) : new Set<string>();
  const to = reais.filter((e) => !bloqueados.has(e.toLowerCase()));

  const base: Omit<LogRow, "status"> = {
    empresa_id: input.empresa?.id ?? null,
    classe: input.classe,
    tipo: input.tipo,
    destinatario: todos.join(", "),
    assunto: input.subject,
    referencia_tipo: input.referencia?.tipo ?? null,
    referencia_id: input.referencia?.id ?? null,
    idempotency_key: input.idempotencyKey ?? null,
  };

  if (to.length === 0) {
    const erro = reais.length ? "destinatário em email_supressoes" : "domínio reservado para testes";
    const envioId = await logInsert({ ...base, status: "suprimido", erro });
    console.warn(`[email] ${input.tipo}: envio pulado, ${erro}`);
    return { ok: false, skipped: "suprimido", envioId };
  }

  const text = input.text ?? htmlToText(input.html);
  const from = resolveFrom(input);
  const replyTo = resolveReplyTo(input);
  const idempotencyKey = chaveIdempotencia(input.idempotencyKey ?? crypto.randomUUID());

  if (DRY_RUN) {
    const envioId = await logInsert({ ...base, status: "dry_run" });
    console.warn(`[email] DRY_RUN tipo=${input.tipo} to=${to.join(",")} subject="${input.subject}" from="${from}"`);
    return { ok: false, skipped: "dry_run", envioId };
  }

  if (!RESEND_API_KEY) {
    throw new Error("[email] RESEND_API_KEY não configurada (defina EMAIL_DRY_RUN=true em dev local)");
  }

  const envioId = await logInsert({ ...base, status: "enviando" });

  const body = JSON.stringify({
    from,
    to,
    subject: input.subject,
    html: input.html,
    text,
    ...(replyTo && { reply_to: replyTo }),
    ...(input.attachments?.length && { attachments: input.attachments }),
    tags: [
      { name: "tipo", value: tagValue(input.tipo) },
      { name: "classe", value: input.classe },
    ],
  });

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const res = await fetchComTempo(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body,
      });

      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { id?: string } | null;
        const resendId = data?.id ?? null;
        await logUpdate(envioId, { status: "enviado", resend_id: resendId, erro: null });
        return { ok: true, resendId, envioId };
      }

      const errBody = await res.text();
      if (ehConflitoDeIdempotencia(res.status, errBody)) {
        await logUpdate(envioId, {
          status: "falhou",
          erro: "duplicado: a chave de idempotência já foi usada nas últimas 24h, o e-mail deste evento já saiu",
        });
        console.warn(`[email] ${input.tipo}: chave de idempotência já usada, envio duplicado ignorado`);
        return { ok: false, skipped: "duplicado", envioId };
      }
      lastError = new Error(`Resend ${res.status}: ${errBody}`);
      // 4xx (fora 429) não melhora repetindo: registra a falha e sai.
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
    if (attempt === MAX_RETRIES - 1) break;

    await sleep(BASE_DELAY_MS * 2 ** attempt);
  }

  const erro = lastError ?? new Error("[email] falha desconhecida");
  await logUpdate(envioId, { status: "falhou", erro: erro.message.slice(0, 2000) });
  throw erro;
}
