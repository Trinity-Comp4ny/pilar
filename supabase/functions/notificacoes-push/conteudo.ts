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

/** "R$ 14040.00" (como o banco grava) vira "R$ 14.040,00". Valor já no padrão BR fica igual. */
export function valoresEmReais(texto: string): string {
  return texto.replace(
    /R\$ ?(-?\d+)\.(\d{2})(?![\d.,]*\d)/g,
    (_, inteiro: string, centavos: string) => `R$ ${inteiro.replace(/\B(?=(\d{3})+$)/g, ".")},${centavos}`
  );
}

/**
 * No celular o título cabe em uma linha e o sistema ainda põe o nome do app embaixo. Os avisos
 * chegam como "O que houve: qual item": o que houve fica no título, o item abre a descrição.
 */
export function separarTitulo(titulo: string, mensagem: string | null): { titulo: string; corpo: string } {
  const partes = /^([^:]{3,40}):\s+(.+)$/s.exec(titulo.trim());
  const corpo = [partes?.[2], mensagem].filter(Boolean).join(" · ");
  return { titulo: partes?.[1] ?? titulo, corpo: valoresEmReais(corpo) };
}

/** Só caminho interno ("/obras/1"). Link externo ou vazio abre o Início (onde fica o sino). */
export function caminhoInterno(link: string | null): string {
  if (!link) return "/inicio";
  const l = link.trim();
  if (!l.startsWith("/") || l.startsWith("//") || l.includes("\\")) return "/inicio";
  return l;
}

export function conteudoDoAviso(n: NotificacaoPush): ConteudoAviso {
  const { titulo, corpo } = separarTitulo(n.titulo, n.mensagem);
  return {
    id: n.id,
    titulo: cortar(valoresEmReais(titulo), MAX_TITULO),
    corpo: cortar(corpo, MAX_CORPO),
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
