/**
 * Direção da troca de tela e de aba (ADR 0069): entrar num item desliza da direita,
 * voltar desliza da esquerda, e telas irmãs só sobem. Diz para onde a pessoa foi.
 */
export type Direcao = "frente" | "volta" | "irma";

const partes = (pathname: string) => pathname.split("/").filter(Boolean);

export function direcaoDaRota(de: string, para: string): Direcao {
  const a = partes(de);
  const b = partes(para);
  const contem = (menor: string[], maior: string[]) =>
    menor.length > 0 && menor.length < maior.length && menor.every((p, i) => maior[i] === p);
  if (contem(a, b)) return "frente";
  if (contem(b, a)) return "volta";
  return "irma";
}

// 16px: o recuo lateral do conteúdo no celular. Mais que isso criaria rolagem lateral.
const DESLOCAMENTO: Record<Direcao, string> = {
  frente: "translateX(16px)",
  volta: "translateX(-16px)",
  irma: "translateY(8px)",
};

export const entradaDaTela = (direcao: Direcao): Keyframe[] => [
  { transform: DESLOCAMENTO[direcao] },
  { transform: "none" },
];

/** Diz ao CSS (`.aba-entra`) para que lado a próxima aba entra. Chamar antes de trocar. */
export function marcarDirecaoDaAba(ids: string[], de: string, para: string) {
  document.documentElement.dataset.abaDirecao = ids.indexOf(para) < ids.indexOf(de) ? "volta" : "frente";
}
