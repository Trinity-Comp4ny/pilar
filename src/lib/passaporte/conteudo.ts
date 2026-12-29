// Passaporte da obra (SPEC 221): o que o escritório escolheu, na ordem em que o dono vai ler. Função pura, sem PDF.
import type { Tables } from "@/integrations/supabase/types";
import { areaDoAmbiente, nomeSalvo, pavimentoComPlanta, type Planta } from "@/lib/planta";
import { formatDate, formatNumber } from "@/lib/format";

export type AmbientePassaporte = Tables<"obra_passaporte_ambiente">;
export type ItemPassaporte = Tables<"obra_passaporte_item">;
export type FotoPassaporte = Tables<"obra_passaporte_foto"> & { registro: { data_registro: string } | null };
export type TipoItem = "equipe" | "material" | "garantia" | "manutencao";

export interface DadosPassaporte {
  ambientes: AmbientePassaporte[];
  itens: ItemPassaporte[];
  fotos: FotoPassaporte[];
}

export interface ObraDoPassaporte {
  nome: string;
  localizacao: string | null;
  cidade: string | null;
  data_fim_real: string | null;
  data_fim_prevista: string | null;
  responsavel: { nome: string } | null;
}

/** Fotos seguidas com a mesma legenda e data dividem uma legenda só. */
export interface GrupoDeFotos {
  paths: string[];
  legenda: string;
  data: string;
}

interface PaginaDeAmbiente {
  id: string;
  nome: string;
  /** Nome com o pavimento quando há dois iguais. */
  rotulo: string;
  /** "2 fotos · 3 itens" */
  resumo: string;
  detalhe: string;
  fotos: GrupoDeFotos[];
  materiais: string[][];
  garantias: string[][];
  /** Só na tela: no PDF a manutenção sai junta, numa página só. */
  manutencao: string[][];
  observacoes: string;
}

export interface ConteudoPassaporte {
  nome: string;
  situacao: string;
  capa: string | null;
  numeros: { valor: number; rotulo: string }[];
  quemFez: string[][];
  ambientes: PaginaDeAmbiente[];
  garantias: string[][];
  manutencao: string[][];
  semRegistro: string[];
}

export const SOBRE_O_DOCUMENTO =
  "Reúne o que o escritório registrou durante a obra. Não é laudo nem certificado. As garantias são dadas por quem fez cada serviço ou fabricou o produto.";

const texto = (v: string | null | undefined) => v?.trim() ?? "";
const junta = (...partes: (string | null | undefined)[]) => partes.map(texto).filter(Boolean).join(" · ");
const chaveDoNome = (s: string | null) => texto(s).toLocaleLowerCase("pt-BR");

/** Dois ambientes com o mesmo nome levam o pavimento junto, para a garantia não ficar no banho errado. */
export function nomeDoAmbiente(a: AmbientePassaporte, todos: AmbientePassaporte[]): string {
  const repetido = todos.some((o) => o.id !== a.id && chaveDoNome(o.nome) === chaveDoNome(a.nome));
  return repetido && texto(a.pavimento) ? `${a.nome} (${a.pavimento})` : a.nome;
}

/** Quanto o ambiente já tem. Zero: vai para "Sem registro" em vez de ganhar página. */
function contarRegistros(ambiente: AmbientePassaporte, { itens, fotos }: DadosPassaporte) {
  const doAmbiente = itens.filter((i) => i.ambiente_id === ambiente.id);
  const nFotos = fotos.filter((f) => f.ambiente_id === ambiente.id).length;
  return {
    fotos: nFotos,
    itens: doAmbiente.length,
    vazio: !nFotos && !doAmbiente.length && !texto(ambiente.observacoes),
  };
}

export function resumoDoAmbiente(a: AmbientePassaporte, dados: DadosPassaporte): string {
  const { fotos, itens, vazio } = contarRegistros(a, dados);
  if (vazio) return "Sem registro";
  return (
    [fotos && `${fotos} ${fotos === 1 ? "foto" : "fotos"}`, itens && `${itens} ${itens === 1 ? "item" : "itens"}`]
      .filter(Boolean)
      .join(" · ") || "Só observações"
  );
}

function agruparFotos(fotos: FotoPassaporte[]): GrupoDeFotos[] {
  const grupos: GrupoDeFotos[] = [];
  for (const f of fotos) {
    const legenda = texto(f.legenda);
    const data = f.registro ? formatDate(f.registro.data_registro) : "";
    const igual = grupos.find((g) => g.legenda === legenda && g.data === data);
    if (igual) igual.paths.push(f.path);
    else grupos.push({ paths: [f.path], legenda, data });
  }
  return grupos;
}

const validade = (i: ItemPassaporte) => (i.vale_ate ? formatDate(i.vale_ate) : "");

export function montarPassaporte(obra: ObraDoPassaporte, dados: DadosPassaporte): ConteudoPassaporte {
  const { ambientes, itens, fotos } = dados;
  const doTipo = (tipo: TipoItem) => itens.filter((i) => i.tipo === tipo);
  const onde = (i: ItemPassaporte) => {
    const a = ambientes.find((x) => x.id === i.ambiente_id);
    return a ? nomeDoAmbiente(a, ambientes) : "Obra toda";
  };
  const fotosDosAmbientes = fotos.filter((f) => f.ambiente_id);
  const garantias = [...doTipo("garantia")].sort((a, b) => (a.vale_ate ?? "9999").localeCompare(b.vale_ate ?? "9999"));
  const entrega = obra.data_fim_real
    ? `Entregue em ${formatDate(obra.data_fim_real)}`
    : obra.data_fim_prevista && `Entrega prevista para ${formatDate(obra.data_fim_prevista)}`;
  const cidade = texto(obra.localizacao).includes(texto(obra.cidade)) ? "" : texto(obra.cidade);
  const comRegistro = (a: AmbientePassaporte) => !contarRegistros(a, dados).vazio;

  return {
    nome: obra.nome,
    situacao: junta(entrega, [texto(obra.localizacao), cidade].filter(Boolean).join(", ")),
    capa: fotos.find((f) => !f.ambiente_id)?.path ?? null,
    numeros: [
      { valor: ambientes.length, rotulo: ambientes.length === 1 ? "ambiente" : "ambientes" },
      {
        valor: fotosDosAmbientes.length,
        rotulo: fotosDosAmbientes.length === 1 ? "foto antes de fechar" : "fotos antes de fechar",
      },
      { valor: garantias.length, rotulo: garantias.length === 1 ? "garantia" : "garantias" },
    ],
    quemFez: [
      ...(obra.responsavel ? [["Responsável", obra.responsavel.nome]] : []),
      ...doTipo("equipe").map((i) => [i.titulo, junta(i.responsavel, i.contato)]),
    ],
    ambientes: ambientes.filter(comRegistro).map((a) => {
      const meus = (tipo: TipoItem) => doTipo(tipo).filter((i) => i.ambiente_id === a.id);
      return {
        id: a.id,
        nome: a.nome,
        rotulo: nomeDoAmbiente(a, ambientes),
        resumo: resumoDoAmbiente(a, dados),
        detalhe: junta(a.pavimento, a.area_m2 ? `${formatNumber(Number(a.area_m2), 2)} m²` : ""),
        fotos: agruparFotos(fotos.filter((f) => f.ambiente_id === a.id)),
        materiais: meus("material").map((i) => [texto(i.onde), i.titulo, texto(i.referencia)]),
        garantias: meus("garantia").map((i) => [
          i.titulo,
          texto(i.responsavel),
          i.vale_ate ? `até ${validade(i)}` : "",
        ]),
        manutencao: meus("manutencao").map((i) => [i.titulo, texto(i.frequencia)]),
        observacoes: texto(a.observacoes),
      };
    }),
    garantias: garantias.map((i) => [i.titulo, onde(i), texto(i.responsavel), validade(i)]),
    manutencao: doTipo("manutencao").map((i) => [i.titulo, onde(i), texto(i.frequencia)]),
    semRegistro: ambientes.filter((a) => !comRegistro(a)).map((a) => nomeDoAmbiente(a, ambientes)),
  };
}

type NovoAmbiente = { nome: string; pavimento: string | null; area_m2: number | null };

/**
 * Ambientes da planta que ainda não estão no passaporte. Compara quantidade por pavimento e nome: dois "Quarto" na
 * planta e um no passaporte falta um.
 */
export function ambientesQueFaltam(
  planta: Planta,
  nomes: Parameters<typeof nomeSalvo>[0],
  atuais: Pick<AmbientePassaporte, "nome" | "pavimento">[]
): NovoAmbiente[] {
  const chave = (a: { nome: string; pavimento: string | null }) => `${chaveDoNome(a.pavimento)}|${chaveDoNome(a.nome)}`;
  const sobra = atuais.map(chave);
  return planta.pavs
    .filter(pavimentoComPlanta)
    .flatMap((p) =>
      p.comodos.map((c) => ({
        nome: (nomeSalvo(nomes, p.nome, c)?.nome ?? c.n).trim().slice(0, 80),
        pavimento: p.nome.slice(0, 80) || null,
        area_m2: areaDoAmbiente(c)?.valor ?? null,
      }))
    )
    .filter((a) => {
      if (!a.nome) return false;
      const i = sobra.indexOf(chave(a));
      if (i < 0) return true;
      sobra.splice(i, 1);
      return false;
    });
}

type FrenteComFornecedor = { nome: string; fornecedor: { nome: string; telefone: string | null } | null };

/** Um "quem fez" por fornecedor das etapas da obra, com os serviços dele. Quem já está na lista não repete. */
export function quemFezDasFrentes(frentes: FrenteComFornecedor[], atuais: ItemPassaporte[]) {
  const ja = new Set(atuais.filter((i) => i.tipo === "equipe").map((i) => chaveDoNome(i.responsavel)));
  const novos = new Map<string, { titulo: string; responsavel: string; contato: string | null }>();
  for (const { nome, fornecedor } of frentes) {
    if (!fornecedor || ja.has(chaveDoNome(fornecedor.nome))) continue;
    const k = chaveDoNome(fornecedor.nome);
    const atual = novos.get(k);
    if (atual) atual.titulo = `${atual.titulo}, ${nome}`.slice(0, 160);
    else
      novos.set(k, {
        titulo: nome.slice(0, 160),
        responsavel: fornecedor.nome.slice(0, 160),
        contato: fornecedor.telefone?.slice(0, 80) ?? null,
      });
  }
  return [...novos.values()];
}
