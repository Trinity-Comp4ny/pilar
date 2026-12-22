import { liberada, type Documento, type VersaoDocumento } from "./documentos";

/** Id do arquivo num endereço do Google Drive. Documento nativo do Google e outras origens não têm PDF para ler. */
export function idNoDrive(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname !== "drive.google.com") return null;
    const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(u.pathname)?.[1] ?? u.searchParams.get("id");
    return id && /^[\w-]+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** O par que interessa ao abrir: a mais nova contra a que está em uso; sem ela, contra a anterior. */
export function parInicial(d: Documento): { antes: VersaoDocumento; depois: VersaoDocumento } | null {
  const [depois, anterior] = d.documento_versoes;
  if (!depois || !anterior) return null;
  const emUso = liberada(d);
  return { antes: emUso && emUso.id !== depois.id ? emUso : anterior, depois };
}

export type Cor = readonly [number, number, number];

/** Abaixo disto o ponto conta como traço; papel e fundo claro ficam de fora. */
const LIMITE_DE_TRACO = 200;

function tracos(rgba: Uint8ClampedArray): Uint8Array {
  const saida = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < saida.length; i++) {
    const p = i * 4;
    const luz = rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;
    saida[i] = rgba[p + 3] > 0 && luz < LIMITE_DE_TRACO ? 1 : 0;
  }
  return saida;
}

/** Há traço no ponto ou encostado nele? Um ponto de folga evita marcar serrilhado como mudança. */
function perto(mapa: Uint8Array, largura: number, altura: number, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= altura) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx;
      if (xx >= 0 && xx < largura && mapa[yy * largura + xx]) return true;
    }
  }
  return false;
}

/**
 * Sobrepõe duas folhas já desenhadas no mesmo tamanho: o que existe nas duas fica cinza, o que saiu e
 * o que entrou ganham cor. Só compara o desenho: não diz se a mudança está certa.
 */
export function sobrepor(
  antes: Uint8ClampedArray,
  depois: Uint8ClampedArray,
  largura: number,
  altura: number,
  cores: { igual: Cor; saiu: Cor; entrou: Cor }
): { pixels: Uint8ClampedArray<ArrayBuffer>; mudou: boolean } {
  const a = tracos(antes);
  const b = tracos(depois);
  const pixels = new Uint8ClampedArray(largura * altura * 4).fill(255);
  let mudou = false;
  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      const i = y * largura + x;
      if (!a[i] && !b[i]) continue;
      let cor = cores.igual;
      if (!b[i] && !perto(b, largura, altura, x, y)) cor = cores.saiu;
      else if (!a[i] && !perto(a, largura, altura, x, y)) cor = cores.entrou;
      if (cor !== cores.igual) mudou = true;
      pixels.set(cor, i * 4);
    }
  }
  return { pixels, mudou };
}

/** Folhas de proporção diferente não se encaixam: a sobreposição enganaria. */
export function mesmaProporcao(a: { width: number; height: number }, b: { width: number; height: number }): boolean {
  return Math.abs(a.width / a.height - b.width / b.height) < 0.01;
}

/** Onde está a marca, em palavras, para a evidência do apontamento. */
export function lugarNaFolha(x: number, y: number): string {
  const linha = y < 1 / 3 ? "no alto" : y > 2 / 3 ? "embaixo" : "no meio";
  const coluna = x < 1 / 3 ? "à esquerda" : x > 2 / 3 ? "à direita" : "ao centro";
  return linha === "no meio" && coluna === "ao centro" ? "no centro da folha" : `${linha}, ${coluna}`;
}
