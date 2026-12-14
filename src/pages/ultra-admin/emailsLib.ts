/**
 * Indicadores dos e-mails transacionais. Cada linha de `email_envios` é uma
 * mensagem para um destinatário (não um evento do provedor).
 */
export type Envio = {
  id: string;
  empresa_id: string | null;
  classe: string;
  tipo: string;
  destinatario: string;
  assunto: string;
  status: string;
  erro: string | null;
  resend_id: string | null;
  referencia_tipo: string | null;
  referencia_id: string | null;
  created_at: string;
  updated_at: string;
};

export type FiltroSituacao = "todos" | "entregues" | "aguardando" | "problema" | "nao_enviados";

export const SITUACOES: Record<Exclude<FiltroSituacao, "todos">, string[]> = {
  entregues: ["entregue"],
  aguardando: ["enviando", "enviado", "atrasado"],
  problema: ["falhou", "bounce", "reclamacao"],
  nao_enviados: ["suprimido", "dry_run"],
};

export function indicadores(envios: Envio[]) {
  const n = (...s: string[]) => envios.filter((e) => s.includes(e.status)).length;
  const entregues = n("entregue", "reclamacao");
  const devolvidos = n("bounce");
  // Só conta na taxa quem já teve resposta do provedor. Reclamação pressupõe entrega.
  const comResposta = entregues + devolvidos;
  return {
    enviados: n("enviado", "entregue", "atrasado", "bounce", "reclamacao"),
    taxaEntrega: comResposta ? Math.round((entregues / comResposta) * 1000) / 10 : null,
    comResposta,
    devolvidos,
    reclamacoes: n("reclamacao"),
    falhas: n("falhou"),
  };
}

const PALAVRAS: Record<string, string> = {
  acao: "ação",
  auth: "conta",
  cobranca: "cobrança",
  exclusao: "exclusão",
  exportacao: "exportação",
  imediata: "imediata",
  lgpd: "LGPD",
  mencao: "menção",
  notificacao: "notificação",
  notificacoes: "notificações",
  recovery: "recuperar senha",
  invite: "convite",
  solicitacao: "solicitação",
};

/** `notificacao_imediata` → `Notificação imediata`: o identificador do modelo, legível. */
export function rotuloTipo(tipo: string): string {
  const t = tipo
    .split("_")
    .map((p) => PALAVRAS[p] ?? p)
    .join(" ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Sinais de que o envio está vivo: o provedor confirma a entrega pelo webhook. */
export function saudeDoEmail(envios: Envio[]) {
  const maisRecente = (datas: string[]) => datas.reduce<string | null>((m, d) => (!m || d > m ? d : m), null);
  return {
    ultimoEnvio: maisRecente(envios.filter((e) => !SITUACOES.nao_enviados.includes(e.status)).map((e) => e.created_at)),
    ultimaEntrega: maisRecente(envios.filter((e) => e.status === "entregue").map((e) => e.updated_at)),
    comProblema: envios.filter((e) => SITUACOES.problema.includes(e.status)).length,
  };
}
