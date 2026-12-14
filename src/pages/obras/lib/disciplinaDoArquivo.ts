export const DISCIPLINAS_PROJETO = [
  { id: "arquitetura", nome: "Arquitetura" },
  { id: "estrutura", nome: "Estrutura" },
  { id: "metálica", nome: "Estrutura metálica" },
  { id: "elétrica", nome: "Elétrica" },
  { id: "hidráulica", nome: "Hidráulica" },
  { id: "outros", nome: "Outra (não entra na planta)" },
] as const;

export type DisciplinaProjeto = (typeof DISCIPLINAS_PROJETO)[number]["id"];

// A ordem importa: "projeto elétrico executivo" é elétrica, não arquitetura.
const PISTAS: [DisciplinaProjeto, RegExp][] = [
  ["elétrica", /ELETRIC|(^|[^A-Z])ELE([^A-Z]|$)|SPDA|LUMINOT/],
  ["hidráulica", /HIDRAUL|(^|[^A-Z])HID([^A-Z]|$)|SANIT|PLUVIAL|ESGOTO/],
  ["metálica", /METALIC|ESMET/],
  ["estrutura", /ESTRUT|(^|[^A-Z])EST\d?([^A-Z]|$)|ESCA|FORMA|ARMA|FUNDAC/],
  ["arquitetura", /ARQ|LAYOUT|PREFEITURA|PLANTA/],
];

/** Sugestão pelo nome; null quando não dá para saber, e aí a pessoa escolhe. */
export function disciplinaDoArquivo(nome: string): DisciplinaProjeto | null {
  const limpo = nome
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();
  return PISTAS.find(([, pista]) => pista.test(limpo))?.[0] ?? null;
}
