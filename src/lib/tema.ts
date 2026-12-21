/**
 * Ajuste do visual só neste aparelho (Portal Ultra > Aparência), por cima dos valores de
 * src/styles/tema.css. Serve para testar ao vivo; o que vale para todos é o tema.css.
 * Só valores desta lista (ou uma cor em hexadecimal) chegam à página.
 */
export interface AjusteTema {
  verde: string;
  fonte: "geist" | "inter" | "sistema";
  cantoBotao: number;
  cantoCampo: number;
  cantoCartao: number;
  cantoSelo: number;
  pesoForte: number;
  traco: number;
}

export const PILULA = 999;

/** Espelho de src/styles/tema.css (o teste confere que os dois dizem o mesmo). */
export const TEMA_PADRAO: AjusteTema = {
  verde: "#A4EC86",
  fonte: "geist",
  cantoBotao: 8,
  cantoCampo: 8,
  cantoCartao: 12,
  cantoSelo: 6,
  pesoForte: 500,
  traco: 1.6,
};

export const FONTES: Record<AjusteTema["fonte"], { nome: string; css: string }> = {
  geist: { nome: "Geist", css: '"Geist", "Inter", system-ui, sans-serif' },
  inter: { nome: "Inter", css: '"Inter", system-ui, sans-serif' },
  sistema: { nome: "Do aparelho", css: "system-ui, sans-serif" },
};

export const OPCOES = {
  cantoBotao: [0, 4, 6, 8, 12, PILULA],
  cantoCampo: [0, 4, 6, 8, 12, PILULA],
  cantoCartao: [0, 4, 8, 12, 16, 20],
  cantoSelo: [0, 4, 6, 8, PILULA],
  pesoForte: [400, 500, 600, 700],
  traco: [1.25, 1.5, 1.6, 1.75, 2],
} as const;

const CHAVE = "pilar:aparencia";
const HEX = /^#[0-9a-f]{6}$/i;

/** Hexadecimal para "matiz saturação% luz%", o formato das variáveis de cor. */
export function hexParaHsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h: Math.round(h * 60), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** Contraste WCAG do texto do app (#1A1A1A) sobre a cor. Texto normal pede 4,5. */
export function contrasteComTexto(hex: string): number {
  const lum = (h: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [claro, escuro] = [lum(hex), lum("#1A1A1A")].sort((a, b) => b - a);
  return (claro + 0.05) / (escuro + 0.05);
}

/** Descarta o que não é opção conhecida: o armazenamento do navegador não é confiável. */
export function sanear(bruto: unknown): AjusteTema {
  const v = (bruto ?? {}) as Partial<Record<keyof AjusteTema, unknown>>;
  const numero = (campo: keyof typeof OPCOES) =>
    (OPCOES[campo] as readonly number[]).find((o) => o === v[campo]) ?? TEMA_PADRAO[campo];
  return {
    verde: typeof v.verde === "string" && HEX.test(v.verde) ? v.verde.toUpperCase() : TEMA_PADRAO.verde,
    fonte: v.fonte === "inter" || v.fonte === "sistema" ? v.fonte : "geist",
    cantoBotao: numero("cantoBotao"),
    cantoCampo: numero("cantoCampo"),
    cantoCartao: numero("cantoCartao"),
    cantoSelo: numero("cantoSelo"),
    pesoForte: numero("pesoForte"),
    traco: numero("traco"),
  };
}

/** Só o que difere do padrão: assim mudar o tema.css continua valendo para o resto. */
export function variaveisDoTema(a: AjusteTema): Record<string, string> {
  const v: Record<string, string> = {};
  if (a.verde !== TEMA_PADRAO.verde) {
    const { h, s, l } = hexParaHsl(a.verde);
    v["--tema-verde"] = `${h} ${s}% ${l}%`;
    v["--tema-verde-suave"] = `${h} ${Math.round(s * 0.85)}% 91%`;
  }
  if (a.fonte !== TEMA_PADRAO.fonte) v["--tema-fonte"] = FONTES[a.fonte].css;
  if (a.cantoBotao !== TEMA_PADRAO.cantoBotao) v["--tema-canto-botao"] = `${a.cantoBotao}px`;
  if (a.cantoCampo !== TEMA_PADRAO.cantoCampo) v["--tema-canto-campo"] = `${a.cantoCampo}px`;
  if (a.cantoCartao !== TEMA_PADRAO.cantoCartao) v["--tema-canto-cartao"] = `${a.cantoCartao}px`;
  if (a.cantoSelo !== TEMA_PADRAO.cantoSelo) v["--tema-canto-selo"] = `${a.cantoSelo}px`;
  if (a.pesoForte !== TEMA_PADRAO.pesoForte) v["--tema-peso-forte"] = String(a.pesoForte);
  if (a.traco !== TEMA_PADRAO.traco) v["--tema-icone-traco"] = String(a.traco);
  return v;
}

const VARIAVEIS = [
  "--tema-verde",
  "--tema-verde-suave",
  "--tema-fonte",
  "--tema-canto-botao",
  "--tema-canto-campo",
  "--tema-canto-cartao",
  "--tema-canto-selo",
  "--tema-peso-forte",
  "--tema-icone-traco",
] as const;

export function aplicarTema(a: AjusteTema): void {
  const raiz = document.documentElement.style;
  const novas = variaveisDoTema(a);
  for (const nome of VARIAVEIS) {
    if (novas[nome]) raiz.setProperty(nome, novas[nome]);
    else raiz.removeProperty(nome);
  }
}

export function lerTema(): AjusteTema {
  try {
    return sanear(JSON.parse(localStorage.getItem(CHAVE) ?? "null"));
  } catch {
    return TEMA_PADRAO;
  }
}

export function guardarTema(a: AjusteTema): void {
  aplicarTema(a);
  try {
    if (Object.keys(variaveisDoTema(a)).length === 0) localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, JSON.stringify(a));
  } catch {
    // Armazenamento bloqueado: vale até recarregar.
  }
}

/** Texto que o dono cola na conversa para o ajuste virar o padrão (tema.css). */
export function temaEmTexto(a: AjusteTema): string {
  const linhas = Object.entries(variaveisDoTema(a)).map(([k, v]) => `${k}: ${v};`);
  return linhas.length
    ? `Aplicar para todos em src/styles/tema.css:\n${linhas.join("\n")}`
    : "O visual está igual ao padrão.";
}

/** Chamado antes do React, para a tela já nascer com o ajuste. */
export function iniciarTema(): void {
  const a = lerTema();
  if (Object.keys(variaveisDoTema(a)).length > 0) aplicarTema(a);
}
