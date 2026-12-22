/** O que a pessoa já enxerga do projeto, virado em fontes numeradas. Puro: quem lê do banco é o index. */
export interface Fonte {
  tipo: "ata" | "documento" | "apontamento" | "escopo" | "disciplina";
  id: string;
  titulo: string;
  data: string | null;
  texto: string;
  obsoleta: boolean;
}

export interface Registros {
  atas: { id: string; titulo: string; data: string; texto: string }[];
  documentos: {
    id: string;
    codigo: string;
    titulo: string;
    disciplina: string | null;
    versoes: {
      revisao: string;
      situacao: string;
      descricao: string | null;
      motivo: string | null;
      criada_em: string;
    }[];
  }[];
  apontamentos: {
    id: string;
    numero: number;
    titulo: string;
    descricao: string | null;
    situacao: string;
    local: string | null;
    evidencia: string | null;
    responsavel: string | null;
    prazo: string | null;
    criado_em: string;
    disciplinas: string[];
    comentarios: string[];
  }[];
  escopos: {
    id: string;
    descricao: string;
    tipo: string | null;
    status: string | null;
    motivo: string | null;
    prazo_dias: number | null;
    criado_em: string;
    itens: string[];
  }[];
  disciplinas: {
    id: string;
    nome: string;
    status: string | null;
    inicio: string | null;
    fim: string | null;
    descricao: string | null;
    observacoes: string | null;
  }[];
}

const SITUACAO_VERSAO: Record<string, string> = {
  rascunho: "rascunho",
  em_revisao: "em revisão",
  liberada: "liberada, em uso",
  reprovada: "reprovada",
  substituida: "substituída",
};
const linhas = (partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join("\n");
const br = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : null);

export function montarFontes(r: Registros, incluirObsoletos: boolean): Fonte[] {
  return [
    ...r.atas.map((a): Fonte => ({
      tipo: "ata",
      id: a.id,
      titulo: a.titulo,
      data: a.data,
      texto: a.texto,
      obsoleta: false,
    })),
    ...r.documentos.flatMap((d) =>
      d.versoes
        .filter((v) => incluirObsoletos || (v.situacao !== "substituida" && v.situacao !== "reprovada"))
        .map((v): Fonte => ({
          tipo: "documento",
          id: d.id,
          titulo: `${d.codigo} ${v.revisao}`,
          data: v.criada_em,
          obsoleta: v.situacao === "substituida" || v.situacao === "reprovada",
          texto: linhas([
            `Documento ${d.codigo}, ${d.titulo}. Revisão ${v.revisao}: ${SITUACAO_VERSAO[v.situacao] ?? v.situacao}.`,
            d.disciplina && `Disciplina: ${d.disciplina}.`,
            v.descricao && `O que mudou: ${v.descricao}`,
            v.motivo && `Observação da revisão: ${v.motivo}`,
          ]),
        }))
    ),
    ...r.apontamentos.map((a): Fonte => ({
      tipo: "apontamento",
      id: a.id,
      titulo: `AP-${String(a.numero).padStart(3, "0")}`,
      data: a.criado_em,
      obsoleta: false,
      texto: linhas([
        `${a.titulo}. Situação: ${a.situacao.replace(/_/g, " ")}.`,
        a.disciplinas.length > 0 && `Disciplinas: ${a.disciplinas.join(", ")}.`,
        a.local && `Local: ${a.local}.`,
        `Responsável: ${a.responsavel ?? "a definir"}. Prazo: ${br(a.prazo) ?? "sem prazo"}.`,
        a.descricao,
        a.evidencia && `Evidência: ${a.evidencia}.`,
        ...a.comentarios.map((c) => `Comentário: ${c}`),
      ]),
    })),
    ...r.escopos.map((e): Fonte => ({
      tipo: "escopo",
      id: e.id,
      titulo: e.tipo === "aditivo" ? "Aditivo" : "Escopo",
      data: e.criado_em,
      obsoleta: false,
      texto: linhas([
        `${e.descricao}. Situação: ${(e.status ?? "sem situação").replace(/_/g, " ")}.`,
        e.motivo && `Motivo: ${e.motivo}`,
        !!e.prazo_dias && `Impacto no prazo: ${e.prazo_dias} dias.`,
        ...e.itens.map((i) => `Item: ${i}`),
      ]),
    })),
    ...r.disciplinas.map((d): Fonte => ({
      tipo: "disciplina",
      id: d.id,
      titulo: d.nome,
      data: null,
      obsoleta: false,
      texto: linhas([
        `Disciplina ${d.nome}. Situação: ${d.status ?? "sem situação"}.`,
        (d.inicio || d.fim) && `Início: ${br(d.inicio) ?? "sem data"}. Previsão: ${br(d.fim) ?? "sem data"}.`,
        d.descricao,
        d.observacoes,
      ]),
    })),
  ];
}

const normal = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Fica com o que fala da pergunta até caber no limite; empate vai para o mais recente. Nada é cortado pela metade. */
export function escolherFontes(fontes: Fonte[], pergunta: string, limite = 90_000): Fonte[] {
  const termos = [...new Set(normal(pergunta).match(/[a-z0-9]{3,}/g) ?? [])];
  const pontos = (f: Fonte) => {
    const texto = normal(`${f.titulo} ${f.texto}`);
    return termos.filter((t) => texto.includes(t)).length;
  };
  let usado = 0;
  return fontes
    .map((f) => ({ f, p: pontos(f) }))
    .sort((a, b) => b.p - a.p || (b.f.data ?? "").localeCompare(a.f.data ?? ""))
    .filter(({ f }) => {
      if (usado + f.texto.length > limite) return false;
      usado += f.texto.length;
      return true;
    })
    .map(({ f }) => f);
}
