/**
 * O que vai dentro do push: o service worker (public/sw.js) lê estes campos
 * para montar a notificação do sistema. Funções puras, testadas em Deno.
 */

export interface NotificacaoPush {
  id: string;
  destinatario_id: string;
  empresa_id: string;
  categoria: string;
  severidade: string;
  titulo: string;
  mensagem: string | null;
  link: string | null;
}

export interface ConteudoAviso {
  id: string;
  titulo: string;
  corpo: string;
  /** Caminho dentro do app. Nunca URL externa: o clique só navega no Pilar. */
  url: string;
  /** Mesma tag substitui o aviso anterior em vez de empilhar. */
  tag: string;
}

/** O serviço de push aceita ~4 KB cifrados; texto longo fica para o sino. */
const MAX_TITULO = 120;
const MAX_CORPO = 240;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cortar(texto: string, max: number): string {
  const t = texto.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

/** Só caminho interno ("/obras/1"). Link externo ou vazio abre o Início (onde fica o sino). */
export function caminhoInterno(link: string | null): string {
  if (!link) return "/inicio";
  const l = link.trim();
  if (!l.startsWith("/") || l.startsWith("//") || l.includes("\\")) return "/inicio";
  return l;
}

export function conteudoDoAviso(n: NotificacaoPush): ConteudoAviso {
  return {
    id: n.id,
    titulo: cortar(n.titulo, MAX_TITULO),
    corpo: n.mensagem ? cortar(n.mensagem, MAX_CORPO) : "",
    url: caminhoInterno(n.link),
    tag: n.id,
  };
}

/** Lista de 1 a 500 uuids, sem repetição; qualquer outra coisa é null. */
export function idsValidos(valor: unknown): string[] | null {
  if (!Array.isArray(valor) || valor.length === 0 || valor.length > 500) return null;
  if (!valor.every((v) => typeof v === "string" && UUID_RE.test(v))) return null;
  return [...new Set(valor as string[])];
}
