/**
 * Desliga o Google Agenda de uma pessoa: revoga o acesso no Google e apaga a chave, as
 * agendas e as reuniões copiadas. Serve ao botão "Desconectar" (SPEC 164) e ao
 * encerramento ou exclusão da conta (SPEC 116).
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { decifrar, revogar } from "./google-drive.ts";
import { createLogger } from "./logger.ts";

const log = createLogger("google-agenda-desconectar");

/** Tabelas com dado da pessoa; a conexão por último, para dar para tentar de novo. */
const TABELAS = [
  "google_drive_oauth_estados",
  "agenda_eventos_google",
  "google_agenda_calendarios",
  "google_agenda_conexoes",
] as const;

export interface OpcoesDesconexao {
  env?: (k: string) => string | undefined;
  revogarNoGoogle?: (token: string) => Promise<void>;
}

export type ResultadoDesconexao = { ok: true } | { ok: false; erro: string };

/**
 * O Google revoga a permissão inteira da conta para o app, não um token só: se a mesma
 * conta sustenta o Drive de um escritório ou a agenda de outra pessoa, revogar derrubaria
 * essas conexões. Nesse caso só apagamos o que é desta pessoa.
 */
async function contaEmUso(svc: SupabaseClient, email: string, usuarioId: string): Promise<boolean> {
  const drive = await svc.from("google_drive_conexoes").select("empresa_id").eq("google_email", email).limit(1);
  if (drive.error) throw new Error(drive.error.message);
  const agenda = await svc
    .from("google_agenda_conexoes")
    .select("usuario_id")
    .eq("google_email", email)
    .neq("usuario_id", usuarioId)
    .limit(1);
  if (agenda.error) throw new Error(agenda.error.message);
  return !!drive.data?.length || !!agenda.data?.length;
}

export async function desconectarAgenda(
  svc: SupabaseClient,
  usuarioId: string,
  { env = (k) => Deno.env.get(k), revogarNoGoogle = revogar }: OpcoesDesconexao = {}
): Promise<ResultadoDesconexao> {
  const { data: conexao, error } = await svc
    .from("google_agenda_conexoes")
    .select("google_email, refresh_token_cifrado")
    .eq("usuario_id", usuarioId)
    .maybeSingle();
  if (error) return { ok: false, erro: `google_agenda_conexoes: ${error.message}` };

  const chave = env("GOOGLE_DRIVE_TOKEN_KEY");
  if (conexao && chave) {
    try {
      if (!(await contaEmUso(svc, conexao.google_email as string, usuarioId))) {
        await revogarNoGoogle(await decifrar(conexao.refresh_token_cifrado as string, chave));
      }
    } catch (e) {
      // Revogar é cortesia: os dados saem daqui de qualquer jeito.
      log.warn("revogar token no Google falhou", { erro: String(e) });
    }
  }

  for (const tabela of TABELAS) {
    const { error: e } = await svc.from(tabela).delete().eq("usuario_id", usuarioId);
    if (e) return { ok: false, erro: `${tabela}: ${e.message}` };
  }
  return { ok: true };
}

/**
 * Conexões de contas já encerradas (as de antes desta limpeza, ou uma que falhou no
 * meio). O cron da agenda passa por aqui antes de sincronizar.
 */
export async function desconectarContasEncerradas(svc: SupabaseClient, opcoes: OpcoesDesconexao = {}): Promise<number> {
  const { data: conexoes, error } = await svc.from("google_agenda_conexoes").select("usuario_id");
  if (error) throw new Error(error.message);
  const ids = (conexoes ?? []).map((c) => c.usuario_id as string);
  if (!ids.length) return 0;
  const { data: encerradas, error: errPerfis } = await svc
    .from("profiles")
    .select("id")
    .in("id", ids)
    .not("desativado_em", "is", null);
  if (errPerfis) throw new Error(errPerfis.message);

  let total = 0;
  for (const perfil of encerradas ?? []) {
    const r = await desconectarAgenda(svc, perfil.id as string, opcoes);
    if (r.ok) total++;
    else log.error("limpar agenda de conta encerrada falhou", null, { usuario_id: perfil.id, erro: r.erro });
  }
  return total;
}
