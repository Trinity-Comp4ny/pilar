import { planejarAplicacaoFluxo, normalizarNomeDisciplina, type DisciplinaNovaDoFluxo } from "@/lib/fluxoCascata";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { lerData, normalizarCelula, type Celula } from "@/lib/planilha";
import type { ProjectStatus } from "@/constants";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";

/**
 * Trazer projetos que já existem (SPEC 202). Planilha e proposta em PDF viram a mesma lista de
 * `ProjetoLido`, que a pessoa confere antes de criar. Aqui só há leitura: gravar é com o hook.
 */
export interface ProjetoLido {
  id: string;
  nome: string;
  cliente: string | null;
  local: string | null;
  area: number | null;
  valor: number | null;
  inicio: string | null;
  previsao: string | null;
  conclusao: string | null;
  status: ProjectStatus;
  disciplinas: string[];
  /** Já existe um projeto com este nome (na Pilar ou acima, na própria planilha). */
  repetido: boolean;
  avisos: string[];
}

export interface PlanilhaDeProjetos {
  projetos: ProjetoLido[];
  /** Mensagem quando nada pôde ser lido. */
  erro: string | null;
}

export const MAX_PROJETOS = 200;

export const MODELO_PROJETOS_CSV = [
  "Projeto;Cliente;Situação;Início;Prazo;Valor;Local;Área (m²);Disciplinas",
  "Casa de exemplo;Cliente de exemplo;Em andamento;05/01/2026;30/04/2026;48000,00;São Paulo, SP;320;Arquitetura, Estrutural",
  "Loja de exemplo;Outro cliente;A iniciar;;;12500,00;;;Arquitetura",
].join("\r\n");

const SINONIMOS = {
  nome: ["projeto", "projetos", "nome", "nome do projeto", "titulo", "empreendimento", "obra"],
  cliente: ["cliente", "nome do cliente", "contratante", "proprietario"],
  status: ["situacao", "status", "fase", "andamento"],
  inicio: ["inicio", "data inicio", "data de inicio", "data inicial"],
  previsao: ["prazo", "entrega", "previsao", "previsao de entrega", "data de entrega", "fim", "termino", "prazo final"],
  conclusao: ["conclusao", "data de conclusao", "concluido em", "entregue em"],
  valor: ["valor", "valor do contrato", "valor contrato", "valor total", "contrato", "honorarios", "preco"],
  local: ["local", "localizacao", "endereco", "cidade"],
  area: ["area", "area total", "metragem", "m2"],
  disciplinas: ["disciplinas", "disciplina", "escopo", "servicos", "servico"],
} as const;
type Coluna = keyof typeof SINONIMOS;

/** "Área (m²)" e "Valor (R$)" valem o mesmo que "Área" e "Valor". */
const cabecalho = (c: Celula) =>
  normalizarCelula(c)
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const texto = (v: Celula, max = 200) =>
  v == null || v instanceof Date ? "" : String(v).replace(/\s+/g, " ").trim().slice(0, max);

/** Número escrito à brasileira ou vindo do Excel. "48.000" é milhar; "48000.5" é decimal. */
export function lerNumero(v: Celula): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  const t = texto(v).replace(/m²|m2/gi, "");
  if (!/\d/.test(t) || /-\s*(r\$)?\s*\d/i.test(t)) return null;
  const n = t.replace(/[^\d.,]/g, "").replace(/[.,]+$/, "");
  if (/^\d+$/.test(n)) return Number(n);
  if (/^\d{1,3}(\.\d{3})+$/.test(n)) return Number(n.replace(/\./g, ""));
  return parseCurrencyString(n);
}

const SITUACOES: [RegExp, ProjectStatus][] = [
  [/^(nao iniciad|a iniciar|a fazer|planej|aguardando inicio|novo)/, "Planejamento"],
  [/^(nao|em) (conclu|finaliz|entreg)/, "Em andamento"],
  [/^(conclu|finaliz|entreg|encerr|pronto)/, "Concluído"],
  [/^cancel/, "Cancelado"],
  [/revis/, "Revisão"],
  [/andamento|execu|ativo|fazendo|iniciad/, "Em andamento"],
];

/** Pausar na Pilar guarda motivo e congela prazos: quem estava pausado entra em andamento, com aviso. */
const PAUSADO = /paus|paralis|suspens|parado/;

function lerStatus(v: Celula, inicio: string | null, hoje: string): { status: ProjectStatus; aviso?: string } {
  const t = normalizarCelula(v);
  if (PAUSADO.test(t)) return { status: "Em andamento", aviso: "Estava pausado: pause no projeto depois de criar." };
  const achado = SITUACOES.find(([re]) => re.test(t))?.[1];
  if (achado) return { status: achado };
  const status = inicio && inicio <= hoje ? "Em andamento" : "Planejamento";
  return t ? { status, aviso: `Situação "${texto(v, 40)}" não reconhecida.` } : { status };
}

export function lerDisciplinas(v: Celula): string[] {
  const vistas = new Set<string>();
  return texto(v, 600)
    .split(/[,;/|+]/)
    .map((d) => d.trim().slice(0, 80))
    .filter((d) => {
      const chave = normalizarNomeDisciplina(d);
      if (!chave || vistas.has(chave)) return false;
      vistas.add(chave);
      return true;
    })
    .slice(0, 20);
}

function acharColunas(linhas: Celula[][]) {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const nomes = linhas[i].map(cabecalho);
    const col: Partial<Record<Coluna, number>> = {};
    for (const k of Object.keys(SINONIMOS) as Coluna[]) {
      // Na ordem dos sinônimos: com "Projeto" e "Nome" na mesma linha, vale "Projeto".
      for (const s of SINONIMOS[k]) {
        const j = nomes.indexOf(s);
        if (j >= 0 && !Object.values(col).includes(j)) {
          col[k] = j;
          break;
        }
      }
    }
    // Uma linha solta com "Projetos" é título, não cabeçalho.
    if (col.nome !== undefined && Object.keys(col).length > 1) return { indice: i, col };
  }
  return null;
}

/** Células da planilha viram projetos para conferir. */
export function lerProjetosDaPlanilha(linhas: Celula[][], existentes: string[], hoje: string): PlanilhaDeProjetos {
  const cab = acharColunas(linhas);
  if (!cab) {
    return {
      projetos: [],
      erro: "Não achei as colunas. Uma linha precisa ter Projeto e mais uma, como Cliente, Prazo ou Valor. Se preferir, use o modelo.",
    };
  }
  const nomes = new Set(existentes.map(normalizarCelula));
  const projetos: ProjetoLido[] = [];
  for (let i = cab.indice + 1; i < linhas.length; i++) {
    const pegar = (k: Coluna) => (cab.col[k] === undefined ? undefined : linhas[i][cab.col[k]]);
    const nome = texto(pegar("nome"), 160);
    if (!nome || /^(sub)?total( geral)?:?$/i.test(nome)) continue;
    const avisos: string[] = [];
    const data = (k: Coluna, rotulo: string) => {
      const lida = lerData(pegar(k));
      const escrita = texto(pegar(k), 30);
      if (!lida && escrita) avisos.push(`${rotulo} "${escrita}" não é uma data.`);
      return lida;
    };
    const inicio = data("inicio", "Início");
    let previsao = data("previsao", "Prazo");
    if (inicio && previsao && previsao < inicio) {
      previsao = null;
      avisos.push("O prazo é anterior ao início e ficou de fora.");
    }
    const { status, aviso } = lerStatus(pegar("status"), inicio, hoje);
    if (aviso) avisos.push(aviso);
    const valor = lerNumero(pegar("valor"));
    if (valor === null && texto(pegar("valor"))) avisos.push("Valor não reconhecido.");
    const chave = normalizarCelula(nome);
    projetos.push({
      id: `linha-${i + 1}`,
      nome,
      cliente: texto(pegar("cliente"), 160) || null,
      local: texto(pegar("local")) || null,
      area: lerNumero(pegar("area")),
      valor,
      inicio,
      previsao,
      conclusao: status === "Concluído" ? data("conclusao", "Conclusão") : null,
      status,
      disciplinas: lerDisciplinas(pegar("disciplinas")),
      repetido: nomes.has(chave),
      avisos,
    });
    nomes.add(chave);
  }
  if (projetos.length === 0) return { projetos, erro: "A planilha tem as colunas, mas nenhum projeto preenchido." };
  if (projetos.length > MAX_PROJETOS) {
    return { projetos: [], erro: `São ${projetos.length} projetos. Divida em arquivos de até ${MAX_PROJETOS}.` };
  }
  return { projetos, erro: null };
}

/** O que a leitura da proposta devolve (edge `proposta-ler`). */
export interface PropostaLida {
  nome: string | null;
  cliente: string | null;
  local: string | null;
  area_m2: number | null;
  valor: number | null;
  data_inicio: string | null;
  data_previsao: string | null;
  prazo_dias: number | null;
  disciplinas: string[];
}

export function projetoDaProposta(p: PropostaLida, existentes: string[], hoje: string): ProjetoLido {
  const inicio = p.data_inicio ?? hoje;
  const porPrazo = p.prazo_dias
    ? new Date(Date.parse(`${inicio}T00:00:00Z`) + p.prazo_dias * 86_400_000).toISOString().slice(0, 10)
    : null;
  const previsao = p.data_previsao && p.data_previsao >= inicio ? p.data_previsao : porPrazo;
  const nome = p.nome ?? (p.cliente ? `Projeto ${p.cliente}` : "");
  const faltam = [!p.cliente && "cliente", !p.valor && "valor", !previsao && "prazo"].filter(Boolean);
  return {
    id: "proposta",
    nome,
    cliente: p.cliente,
    local: p.local,
    area: p.area_m2,
    valor: p.valor,
    inicio,
    previsao,
    conclusao: null,
    status: inicio <= hoje ? "Em andamento" : "Planejamento",
    disciplinas: p.disciplinas,
    repetido: nome !== "" && existentes.map(normalizarCelula).includes(normalizarCelula(nome)),
    avisos: faltam.length > 0 ? [`Não achei no documento: ${faltam.join(", ")}.`] : [],
  };
}

/** O fluxo do escritório que cobre mais disciplinas da lista. */
function fluxoMaisParecido(nomes: string[], fluxos: FluxoDisciplinaTemplate[][]): FluxoDisciplinaTemplate[] {
  const alvo = new Set(nomes.map(normalizarNomeDisciplina));
  const cobre = (f: FluxoDisciplinaTemplate[]) => f.filter((d) => alvo.has(normalizarNomeDisciplina(d.nome))).length;
  return fluxos.reduce<FluxoDisciplinaTemplate[]>((melhor, f) => (cobre(f) > cobre(melhor) ? f : melhor), []);
}

/**
 * Disciplinas com as tarefas do fluxo do escritório. As datas só entram em projeto que começa de hoje em
 * diante: num projeto antigo, elas nasceriam atrasadas e encheriam a pessoa de aviso falso.
 */
export function montarDisciplinas(
  projeto: Pick<ProjetoLido, "disciplinas" | "inicio" | "status">,
  fluxos: FluxoDisciplinaTemplate[][],
  hoje: string
): (DisciplinaNovaDoFluxo & { status?: string })[] {
  if (projeto.status === "Concluído" || projeto.status === "Cancelado") {
    const status = projeto.status === "Concluído" ? "Concluído" : undefined;
    return projeto.disciplinas.map((nome, i) => ({
      nome,
      ordem_etapa: i + 1,
      data_inicio: null,
      data_fim: null,
      responsavel_ids: [],
      ...(status ? { status } : {}),
    }));
  }
  const fluxo = fluxoMaisParecido(projeto.disciplinas, fluxos);
  const ultima = Math.max(0, ...fluxo.map((d) => d.ordem));
  const itens = projeto.disciplinas.map((nome, i): FluxoDisciplinaTemplate => {
    const doFluxo = fluxo.find((d) => normalizarNomeDisciplina(d.nome) === normalizarNomeDisciplina(nome));
    return doFluxo ?? { nome, ordem: ultima + i + 1 };
  });
  const inicio = projeto.inicio && projeto.inicio >= hoje ? projeto.inicio : undefined;
  return planejarAplicacaoFluxo(itens, [], inicio).novas;
}
