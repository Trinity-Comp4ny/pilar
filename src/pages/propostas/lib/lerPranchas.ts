/**
 * Lê ambientes e áreas escritos numa prancha em PDF (SPEC 210). Só o que está escrito: nada é medido nem estimado.
 * Regras medidas em pranchas reais na pesquisa do leitor (scripts/leitor-de-projetos, `rotulos_area`).
 */

/** Pedaço de texto já na posição em que aparece na folha; `giro` em graus (0, 90, 180 ou 270). */
export interface Pedaco {
  texto: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
  giro: number;
}

/** Retângulo de 0 a 1 em relação à folha. */
export interface Lugar {
  x: number;
  y: number;
  l: number;
  a: number;
}

export interface AmbienteEscrito {
  nome: string;
  area: number;
  externo: boolean;
  lugar: Lugar;
}

export interface FolhaLida {
  temTexto: boolean;
  ambientes: AmbienteEscrito[];
  /** Área construída ou total escrita na folha; a maior, quando há mais de uma. */
  construida: number | null;
}

/** Linha no eixo da própria escrita: `u` corre com o texto e `v` desce. Assim o texto girado segue as mesmas regras. */
interface Linha {
  texto: string;
  u0: number;
  u1: number;
  v: number;
  h: number;
  giro: number;
}

const NUMERO = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,4}(?:[.,]\d{1,2})?`;
const M2 = String.raw`m\s*(?:²|2)`;
const AREA = new RegExp(String.raw`^(.*?)(?:\b[AS]\s*[=:]\s*)?(?<![\d.,/])(${NUMERO})\s*${M2}\.?$`, "i");
const CONSTRUIDA = /^(?:[aá]rea\s+)?(?:total\s+)?(?:constru[ií]da|edificada)(?:\s+total)?|^[aá]rea\s+total/i;
const CONSTRUIDA_NUMERO = new RegExp(String.raw`(${NUMERO})\s*(?:${M2})?\.?$`, "i");
const NAO_E_AMBIENTE =
  /^(?:terreno|lote|total|sub-?total|soma|constru|edific|[aá]rea|folhas?\b|\(|perme[aá]|cobertura|telhado|taxa|coef|proje[cç][aã]o|ocupa|recuo|fachada|escala|p[eé]\s*direito|p\.?\s*d\.?\b)/i;
const GENERICO = /^[aá]rea(?:\s+[uú]til)?\s*[.:=]*$/i;
const EXTERNO = /^(?:jardim|jardins|gramado|piscina|prainha|deck|spa\b|quintal|recuo|calçada|passeio)/i;
const PALAVRA = /\p{L}{2,}/u;

const MIN_AREA = 0.4;
const MAX_AREA = 3000;
const MAX_NOME = 40;
const MIN_LETRAS = 20;

export function lerNumero(texto: string): number {
  // Com vírgula, o ponto é de milhar; sem vírgula, só é milhar quando separa três dígitos.
  const limpo = /,/.test(texto) || /^\d{1,3}(?:\.\d{3})+$/.test(texto) ? texto.replace(/\./g, "") : texto;
  return Number(limpo.replace(",", "."));
}

const limpar = (s: string) => s.replace(/\s+/g, " ").trim();
const nomeLimpo = (s: string) => limpar(s.replace(/^[\s\-–:.=|]+|[\s\-–:.=|]+$/g, ""));

function noEixo(p: Pedaco): Omit<Linha, "texto"> {
  // Para o texto girado, troca os eixos de modo que `u` siga a leitura.
  const [u, v] =
    p.giro === 90 ? [p.y, -p.x] : p.giro === 180 ? [-p.x, -p.y] : p.giro === 270 ? [-p.y, p.x] : [p.x, p.y];
  return { u0: u, u1: u + p.largura, v, h: p.altura, giro: p.giro };
}

/** Junta os pedaços vizinhos: o CAD costuma quebrar o rótulo em letras e pôr o "2" do m² um pouco acima. */
export function montarLinhas(pedacos: Pedaco[]): Linha[] {
  const linhas: Linha[] = [];
  const itens = pedacos
    .filter((p) => p.texto.trim() && p.altura > 0)
    .map((p) => ({ texto: p.texto, ...noEixo(p) }))
    .sort((a, b) => a.giro - b.giro || a.u0 - b.u0);
  // Só as linhas que ainda podem receber o próximo pedaço, para folha com milhares de textos não ficar lenta.
  let abertas: Linha[] = [];
  let giro = NaN;
  for (const i of itens) {
    if (i.giro !== giro) {
      abertas = [];
      giro = i.giro;
    }
    abertas = abertas.filter((l) => i.u0 - l.u1 <= l.h);
    const l = abertas
      .filter((o) => {
        const h = Math.max(o.h, i.h);
        const folga = i.u0 - o.u1;
        return folga > -0.5 * h && folga <= 0.8 * h && Math.abs(i.v - o.v) < 0.55 * h;
      })
      .sort((a, b) => Math.abs(i.v - a.v) - Math.abs(i.v - b.v))[0];
    if (!l) {
      const nova = { ...i };
      linhas.push(nova);
      abertas.push(nova);
      continue;
    }
    l.texto += (i.u0 - l.u1 > 0.18 * Math.min(l.h, i.h) ? " " : "") + i.texto;
    l.u1 = Math.max(l.u1, i.u1);
    if (i.h > l.h) {
      l.h = i.h;
      l.v = i.v;
    }
  }
  return linhas.map((l) => ({ ...l, texto: limpar(l.texto) }));
}

const meio = (l: Linha) => (l.u0 + l.u1) / 2;
const temNome = (l: Linha) => PALAVRA.test(l.texto) && !AREA.test(l.texto);

/** O texto logo acima, centrado ou alinhado à esquerda: "SALA" em cima de "24,60 m²". */
function acima(de: Linha, linhas: Linha[], aceita: (l: Linha) => boolean = () => true): Linha | undefined {
  return linhas
    .filter((o) => {
      const h = Math.max(o.h, de.h);
      const sobe = de.v - o.v;
      const alinhada = Math.abs(meio(o) - meio(de)) < 4 * h || Math.abs(o.u0 - de.u0) < h;
      return o.giro === de.giro && sobe > 0.5 * h && sobe < 2.6 * h && alinhada && temNome(o) && aceita(o);
    })
    .sort((a, b) => de.v - a.v - (de.v - b.v))[0];
}

/** Linha de quadro de áreas: o nome fica à esquerda, na mesma altura. */
function aEsquerda(de: Linha, linhas: Linha[]): Linha | undefined {
  return linhas
    .filter(
      (o) =>
        o.giro === de.giro &&
        Math.abs(o.v - de.v) < 0.5 * Math.max(o.h, de.h) &&
        o.u1 <= de.u0 + 1 &&
        de.u0 - o.u1 < 30 * de.h &&
        temNome(o)
    )
    .sort((a, b) => b.u1 - a.u1)[0];
}

function lugarDe(l: Linha, folha: { largura: number; altura: number }): Lugar {
  const comprimento = l.u1 - l.u0;
  // `v` é a linha de base; a letra sobe a partir dela.
  const [x, y, w, h] =
    l.giro === 90
      ? [-l.v, l.u0, l.h, comprimento]
      : l.giro === 180
        ? [-l.u1, -l.v, comprimento, l.h]
        : l.giro === 270
          ? [l.v - l.h, -l.u1, l.h, comprimento]
          : [l.u0, l.v - l.h, comprimento, l.h];
  return { x: x / folha.largura, y: y / folha.altura, l: w / folha.largura, a: h / folha.altura };
}

function areaConstruida(linhas: Linha[]): number | null {
  const achadas: number[] = [];
  for (const l of linhas) {
    if (!CONSTRUIDA.test(l.texto)) continue;
    const naLinha = l.texto.match(CONSTRUIDA_NUMERO);
    // Sem o número na mesma linha, procura à direita, onde o quadro de áreas o põe.
    const aoLado = linhas
      .filter(
        (o) =>
          o.giro === l.giro &&
          Math.abs(o.v - l.v) < 0.5 * Math.max(o.h, l.h) &&
          o.u0 >= l.u1 - 1 &&
          o.u0 - l.u1 < 30 * l.h &&
          CONSTRUIDA_NUMERO.test(o.texto)
      )
      .sort((a, b) => a.u0 - b.u0)[0];
    const numero = naLinha?.[1] ?? aoLado?.texto.match(CONSTRUIDA_NUMERO)?.[1];
    const valor = numero ? lerNumero(numero) : 0;
    if (valor > 1) achadas.push(valor);
  }
  return achadas.length ? Math.max(...achadas) : null;
}

export function lerFolha(pedacos: Pedaco[], folha: { largura: number; altura: number }): FolhaLida {
  const linhas = montarLinhas(pedacos);
  const letras = linhas.reduce((n, l) => n + (l.texto.match(/[\p{L}\d]/gu)?.length ?? 0), 0);
  const ambientes: AmbienteEscrito[] = [];
  for (const l of linhas) {
    // Pontinhos ligam nome e valor no quadro resumo (terreno, ocupação), nunca no rótulo do ambiente.
    if (l.texto.includes("..")) continue;
    const m = l.texto.match(AREA);
    if (!m) continue;
    const area = lerNumero(m[2]);
    if (!(area >= MIN_AREA && area <= MAX_AREA)) continue;

    let dono: Linha | undefined;
    let nome = nomeLimpo(m[1]);
    if (GENERICO.test(m[1].trim()) || !PALAVRA.test(nome)) {
      dono = acima(l, linhas);
      // Três linhas: "NOME", "Área", "5,35 m²".
      if (dono && GENERICO.test(dono.texto)) dono = acima(dono, linhas, (o) => !GENERICO.test(o.texto));
      dono ??= aEsquerda(l, linhas);
      nome = dono ? nomeLimpo(dono.texto) : "";
    }
    if (!nome || nome.length > MAX_NOME || NAO_E_AMBIENTE.test(nome)) continue;
    const daArea = lugarDe(l, folha);
    const doNome = dono ? lugarDe(dono, folha) : daArea;
    const x = Math.min(daArea.x, doNome.x);
    const y = Math.min(daArea.y, doNome.y);
    ambientes.push({
      nome,
      area,
      externo: EXTERNO.test(nome),
      lugar: {
        x,
        y,
        l: Math.max(daArea.x + daArea.l, doNome.x + doNome.l) - x,
        a: Math.max(daArea.y + daArea.a, doNome.y + doNome.a) - y,
      },
    });
  }
  return { temTexto: letras >= MIN_LETRAS, ambientes, construida: areaConstruida(linhas) };
}

type Matriz = number[];
/** Texto do pdf.js para a posição na folha. `matriz` é a da página: já conta a rotação dela. */
export function pedacoDoPdf(item: { str: string; transform: Matriz; width: number }, matriz: Matriz): Pedaco | null {
  const [a, b, c, d, e, f] = item.transform;
  const [A, B, C, D, E, F] = matriz;
  const dx = A * a + C * b;
  const dy = B * a + D * b;
  const altura = Math.hypot(A * c + C * d, B * c + D * d);
  if (!item.str.trim() || !altura) return null;
  const graus = (Math.atan2(dy, dx) * 180) / Math.PI;
  const giro = (Math.round(graus / 90) * 90 + 360) % 360;
  // Texto inclinado (cota de parede torta) não segue linha nenhuma.
  if (Math.abs(((graus - giro + 540) % 360) - 180) > 8) return null;
  return {
    texto: item.str,
    x: A * e + C * f + E,
    y: B * e + D * f + F,
    largura: item.width * Math.hypot(A, B),
    altura,
    giro,
  };
}
