/**
 * Motor de consulta aberta (SPEC 213). O modelo descreve O QUE quer (fonte, filtros, medidas,
 * agrupamento) e este código lê com o token do usuário, faz a conta e diz o que ficou de fora.
 * Não há SQL vindo do modelo: fonte, campo e valor são conferidos contra o catálogo.
 *
 * Todo resultado traz `lacunas`: os registros que deveriam entrar na conta e não entraram porque
 * falta um dado (projeto sem área, concluído sem data de conclusão), com nome e link.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../schemas.ts";
import {
  type Campo,
  COM_EXCLUSAO,
  contar,
  type Fonte,
  FONTES,
  legivel,
  type Linha,
  NOMES_DAS_FONTES,
  type Permissao,
  type Relacao,
  RELACOES,
  SEM_EMPRESA,
} from "./catalogo.ts";

const PAGINA = 1000;
/** Acima disto o total não sairia completo: melhor recusar do que somar uma parte. */
export const TETO_REGISTROS = 20_000;
const MAX_GRUPOS = 60;
const MAX_LINHAS = 50;
const MAX_NOMES_NA_LACUNA = 15;

/** Erro que o modelo pode ler e corrigir (campo errado, sem acesso). Nunca leva detalhe do banco. */
export class ErroDeConsulta extends Error {}

const valorSchema = z.union([z.string().max(200), z.number(), z.boolean()]);

export const OPERADORES = [
  "igual",
  "diferente",
  "contem",
  "em",
  "maior_ou_igual",
  "menor_ou_igual",
  "maior",
  "menor",
  "entre",
  "preenchido",
  "vazio",
] as const;
export const CALCULOS = ["contar", "somar", "media", "minimo", "maximo"] as const;
export const PERIODOS = ["dia", "mes", "trimestre", "ano"] as const;

export const ArgsConsulta = z.object({
  fonte: z.string().max(60),
  filtros: z
    .array(
      z.object({
        campo: z.string().max(60),
        op: z.enum(OPERADORES),
        valor: z.union([valorSchema, z.array(valorSchema).max(30)]).nullish(),
      })
    )
    .max(8)
    .default([]),
  medidas: z
    .array(z.object({ calculo: z.enum(CALCULOS), campo: z.string().max(60).nullish() }))
    .max(6)
    .default([]),
  agrupar_por: z
    .array(z.object({ campo: z.string().max(60), por: z.enum(PERIODOS).nullish() }))
    .max(2)
    .default([]),
  listar: z
    .object({
      campos: z.array(z.string().max(60)).max(12).default([]),
      ordenar_por: z.string().max(60).nullish(),
      ordem: z.enum(["crescente", "decrescente"]).default("crescente"),
      limite: z.number().int().min(1).max(MAX_LINHAS).default(20),
    })
    .nullish(),
});
export type ArgsConsulta = z.infer<typeof ArgsConsulta>;
type Filtro = ArgsConsulta["filtros"][number];

export type Lacuna = {
  campo: string;
  /** Frase pronta com o que falta e o efeito no resultado. */
  explicacao: string;
  quantidade: number;
  de: number;
  registros: { id: string; nome: string; link: string }[];
};

export type ResultadoConsulta = {
  fonte: string;
  criterio: string;
  total: number;
  mostrando?: number;
  medidas: Record<string, number | null>;
  grupos?: { grupo: Record<string, string>; total: number; medidas: Record<string, number | null> }[];
  grupos_omitidos?: number;
  /** Entrada menos saída, quando a consulta agrupa só por tipo. */
  diferenca?: Record<string, number>;
  /** Resultado vazio: quantos registros haveria sem cada filtro. Mostra qual filtro zerou a conta. */
  sem_cada_filtro?: { filtro: string; total: number }[];
  /** Nomes completos achados por uma busca por parte do texto (até 5 por campo). */
  encontrados?: Record<string, string[]>;
  linhas?: Linha[];
  lacunas: Lacuna[];
};

/** Um registro já traduzido para os campos do catálogo, com a linha crua ao lado. */
type Registro = { valores: Linha; cru: Linha };

// ---------------------------------------------------------------------------
// Valores
// ---------------------------------------------------------------------------
/** Compara texto sem caixa, acento nem sublinhado: "em_andamento" = "Em Andamento". */
export function normalizar(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_\s]+/g, " ")
    .trim()
    .toLowerCase();
}

const vazio = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const numerico = (c: Campo) => c.tipo === "numero" || c.tipo === "dinheiro";
const dataBR = (iso: string) => iso.split("-").reverse().join("/");
const FUSO = "America/Sao_Paulo";

/** Hoje (AAAA-MM-DD) no horário do escritório. */
export function hojeNoEscritorio(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
}

function lerValor(c: Campo, v: unknown): unknown {
  if (vazio(v)) return null;
  if (numerico(c)) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  if (c.tipo === "data") {
    const s = String(v);
    // Data com hora vem em UTC: converte para o dia do escritório.
    return s.length > 10 ? hojeNoEscritorio(new Date(s)) : s;
  }
  if (Array.isArray(v)) return v.join(", ");
  return v;
}

function faltaNaConta(c: Campo, v: unknown): boolean {
  return vazio(v) || (c.zeroEhFalta === true && Number(v) === 0);
}

// Soma em décimos de milésimo: dinheiro e quantidade sem erro de ponto flutuante.
const ESCALA = 10_000;
const somar = (ns: number[]) => ns.reduce((s, n) => s + Math.round(n * ESCALA), 0) / ESCALA;
const arredondar = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------
async function lerTudo(db: SupabaseClient, empresaId: string, tabela: string, colunas: string): Promise<Linha[]> {
  const linhas: Linha[] = [];
  let total = 0;
  do {
    let q = db.from(tabela).select(colunas, { count: "exact" });
    if (!SEM_EMPRESA.has(tabela)) q = q.eq("empresa_id", empresaId);
    if (COM_EXCLUSAO.has(tabela)) q = q.is("deleted_at", null);
    const { data, count, error } = await q.order("id").range(linhas.length, linhas.length + PAGINA - 1);
    if (error) throw new Error(`falha ao ler ${tabela}: ${error.message}`);
    const pagina = (data ?? []) as unknown as Linha[];
    total = count ?? linhas.length + pagina.length;
    if (total > TETO_REGISTROS) {
      throw new ErroDeConsulta(`São ${total} registros, mais do que dá para somar com segurança numa consulta.`);
    }
    if (pagina.length === 0) break;
    linhas.push(...pagina);
  } while (linhas.length < total);
  // Total parcial é pior que nenhum total.
  if (linhas.length < total) throw new Error(`leitura incompleta de ${tabela}: ${linhas.length} de ${total}`);
  return linhas;
}

async function exigirAcesso(db: SupabaseClient, f: Fonte, campos: string[], semFolha = false): Promise<void> {
  const permissoes = new Set<Permissao>(f.permissao ? [f.permissao] : []);
  for (const c of campos) {
    const restrito = f.campos[c]?.restrito;
    if (restrito) permissoes.add(restrito);
  }
  if (semFolha && permissoes.has("folha")) {
    throw new ErroDeConsulta(
      "Salários e folha de pagamento só podem ser consultados dentro da Pilar, não por aplicativo externo."
    );
  }
  // Leitura por GET: o token de app externo (MCP) não pode fazer POST no banco.
  const checar = async (rpc: string, args: Record<string, unknown>, motivo: string) => {
    const { data, error } = await db.rpc(rpc, args, { get: true });
    if (error) throw new Error(`falha ao checar acesso (${rpc}): ${error.message}`);
    if (data !== true) throw new ErroDeConsulta(motivo);
  };
  if (f.modulo) {
    await checar(
      "user_has_feature",
      { p_feature: f.modulo, p_min_level: "viewer" },
      `SEM ACESSO: o perfil de quem pergunta não tem acesso a ${f.titulo}. Diga isso; não diga que não há registros.`
    );
  }
  const motivo = (o: string) =>
    `SEM ACESSO: o perfil de quem pergunta não vê ${o}. Diga isso; não diga que o valor é zero ou que não existe.`;
  if (permissoes.has("financeiro")) await checar("can_view_financeiro", {}, motivo("valores financeiros"));
  if (permissoes.has("folha")) await checar("can_view_folha", {}, motivo("salários e folha de pagamento"));
}

async function carregar(db: SupabaseClient, empresaId: string, f: Fonte, usados: Set<string>, hoje: string) {
  // Campo calculado e condição de preenchimento olham outros campos: a fonte vem inteira, menos o que é
  // restrito e não foi pedido (esse nem sai do banco).
  const campos = Object.entries(f.campos).filter(
    ([n, c]) => !c.restrito || c.restrito === f.permissao || usados.has(n)
  );
  const colunas = new Set(["id"]);
  for (const [n, c] of campos) colunas.add(c.coluna ?? n);
  for (const p of f.pais ?? []) colunas.add(p.coluna);
  for (const c of f.sempre?.colunas ?? []) colunas.add(c);
  for (const c of f.colunasDoLink ?? []) colunas.add(c);

  const relacoes = new Set<Relacao>((f.pais ?? []).map((p) => p.relacao));
  for (const [n, c] of campos) if (c.nomeDe && (usados.has(n) || n === f.rotulo)) relacoes.add(c.nomeDe);

  const [linhas, ...listas] = await Promise.all([
    lerTudo(db, empresaId, f.tabela, [...colunas].join(", ")),
    ...[...relacoes].map((r) => lerTudo(db, empresaId, RELACOES[r].tabela, RELACOES[r].colunas)),
  ]);
  const nomes = new Map<Relacao, Map<string, string | null>>();
  [...relacoes].forEach((r, i) =>
    nomes.set(r, new Map(listas[i].map((l) => [String(l.id), RELACOES[r].nome(l)] as const)))
  );

  const registros: Registro[] = [];
  for (const cru of linhas) {
    if (f.sempre && !f.sempre.filtro(cru)) continue;
    if (f.pais?.some((p) => cru[p.coluna] && !nomes.get(p.relacao)!.has(String(cru[p.coluna])))) continue;
    const valores: Linha = {};
    for (const [n, c] of campos) {
      if (c.calcular) continue;
      const bruto = cru[c.coluna ?? n];
      valores[n] = c.nomeDe ? (nomes.get(c.nomeDe)?.get(String(bruto)) ?? null) : lerValor(c, bruto);
    }
    for (const [n, c] of campos) if (c.calcular) valores[n] = c.calcular(valores, hoje, cru) ?? null;
    registros.push({ valores, cru });
  }
  return registros;
}

// ---------------------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------------------
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function campoDe(f: Fonte, nomeFonte: string, nome: string): Campo {
  const c = Object.hasOwn(f.campos, nome) ? f.campos[nome] : undefined;
  if (!c) {
    throw new ErroDeConsulta(`"${nome}" não existe em ${nomeFonte}. Campos: ${Object.keys(f.campos).join(", ")}.`);
  }
  return c;
}

/** Confere o valor do filtro contra o tipo do campo e devolve pronto para comparar. */
function valorDoFiltro(c: Campo, nome: string, v: unknown): string | number | boolean {
  if (numerico(c)) {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    if (!Number.isFinite(n)) throw new ErroDeConsulta(`"${nome}" pede número no filtro.`);
    return n;
  }
  if (c.tipo === "data") {
    if (typeof v !== "string" || !ISO.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) {
      throw new ErroDeConsulta(`"${nome}" pede data AAAA-MM-DD no filtro.`);
    }
    return v;
  }
  if (c.tipo === "sim_nao") {
    if (typeof v === "boolean") return v;
    // O resultado mostra "sim" e "não", então o modelo filtra com as mesmas palavras.
    const dito = normalizar(v);
    if (dito === "true" || dito === "sim") return true;
    if (dito === "false" || dito === "nao") return false;
    throw new ErroDeConsulta(`"${nome}" pede true ou false no filtro.`);
  }
  if (vazio(v)) throw new ErroDeConsulta(`Falta o valor do filtro em "${nome}".`);
  if (c.tipo === "opcao" && !c.opcoes?.some((o) => normalizar(o) === normalizar(v))) {
    throw new ErroDeConsulta(`"${v}" não é um valor de "${nome}". Valores: ${c.opcoes?.join(", ")}.`);
  }
  return normalizar(v);
}

type Teste = { filtro: Filtro; campo: Campo; passa: (v: unknown) => boolean; exigeValor: boolean; frase: string };

const NOME_DO_OPERADOR: Record<string, string> = {
  igual: "igual a",
  diferente: "diferente de",
  contem: "contendo",
  em: "em",
  maior_ou_igual: "a partir de",
  menor_ou_igual: "até",
  maior: "maior que",
  menor: "menor que",
};

function montarFiltro(f: Fonte, nomeFonte: string, filtro: Filtro): Teste {
  const campo = campoDe(f, nomeFonte, filtro.campo);
  const nome = legivel(filtro.campo);
  const mostrar = (v: unknown) =>
    typeof v === "boolean" ? (v ? "sim" : "não") : typeof v === "string" && ISO.test(v) ? dataBR(v) : String(v);
  const { op } = filtro;

  if (op === "preenchido" || op === "vazio") {
    const passa = (v: unknown) => faltaNaConta(campo, v) === (op === "vazio");
    return { filtro, campo, passa, exigeValor: false, frase: `${nome} ${op === "vazio" ? "sem preenchimento" : op}` };
  }
  const pronto = (v: unknown) => (vazio(v) ? null : typeof v === "string" && campo.tipo !== "data" ? normalizar(v) : v);
  const com = (teste: (x: string | number | boolean) => boolean, frase: string): Teste => ({
    filtro,
    campo,
    exigeValor: true,
    frase,
    passa: (v) => {
      const x = pronto(v);
      return x !== null && teste(x as string | number | boolean);
    },
  });

  if (op === "em" || op === "entre") {
    const lista = Array.isArray(filtro.valor) ? filtro.valor : [];
    if (lista.length === 0 || (op === "entre" && lista.length !== 2)) {
      throw new ErroDeConsulta(`"${op}" em "${filtro.campo}" pede ${op === "entre" ? "[início, fim]" : "uma lista"}.`);
    }
    const vs = lista.map((v) => valorDoFiltro(campo, filtro.campo, v));
    if (op === "em") return com((x) => vs.includes(x), `${nome} em ${lista.map(mostrar).join(" ou ")}`);
    if (!numerico(campo) && campo.tipo !== "data") {
      throw new ErroDeConsulta(`"entre" só vale para número e data; "${filtro.campo}" não é.`);
    }
    if (vs[1] < vs[0]) throw new ErroDeConsulta(`Em "${filtro.campo}", o fim vem antes do início.`);
    return com((x) => x >= vs[0] && x <= vs[1], `${nome} entre ${mostrar(vs[0])} e ${mostrar(vs[1])}`);
  }

  if (Array.isArray(filtro.valor)) throw new ErroDeConsulta(`"${op}" em "${filtro.campo}" pede um valor só.`);
  if (op === "contem") {
    if (campo.tipo !== "texto") throw new ErroDeConsulta(`"contem" só vale para texto; "${filtro.campo}" não é.`);
    const termo = normalizar(filtro.valor);
    if (!termo) throw new ErroDeConsulta(`Falta o valor do filtro em "${filtro.campo}".`);
    return com((x) => String(x).includes(termo), `${nome} contendo "${filtro.valor}"`);
  }
  const alvo = valorDoFiltro(campo, filtro.campo, filtro.valor);
  const frase = `${nome} ${NOME_DO_OPERADOR[op]} ${mostrar(filtro.valor)}`;
  if (op === "igual") return com((x) => x === alvo, frase);
  if (op === "diferente") return com((x) => x !== alvo, frase);
  if (!numerico(campo) && campo.tipo !== "data") {
    throw new ErroDeConsulta(`"${op}" só vale para número e data; "${filtro.campo}" não é.`);
  }
  if (op === "maior") return com((x) => x > alvo, frase);
  if (op === "menor") return com((x) => x < alvo, frase);
  return op === "maior_ou_igual" ? com((x) => x >= alvo, frase) : com((x) => x <= alvo, frase);
}

// ---------------------------------------------------------------------------
// Medidas e grupos
// ---------------------------------------------------------------------------
type Medida = { nome: string; calculo: (typeof CALCULOS)[number]; campo?: string };

function montarMedidas(f: Fonte, a: ArgsConsulta): Medida[] {
  const medidas: Medida[] = [];
  for (const m of a.medidas) {
    if (m.calculo === "contar") continue; // o total sempre vem
    if (!m.campo) throw new ErroDeConsulta(`"${m.calculo}" precisa de um campo.`);
    const c = campoDe(f, a.fonte, m.campo);
    if (!numerico(c)) {
      const dica =
        c.tipo === "data" ? ` Para a primeira ou a última data, use "listar" ordenado por "${m.campo}".` : "";
      throw new ErroDeConsulta(`Não dá para calcular "${m.calculo}" de "${m.campo}".${dica}`);
    }
    medidas.push({ nome: `${m.calculo}_${m.campo}`, calculo: m.calculo, campo: m.campo });
  }
  return medidas;
}

function medir(f: Fonte, medidas: Medida[], registros: Registro[]): Record<string, number | null> {
  const r: Record<string, number | null> = {};
  for (const m of medidas) {
    const c = f.campos[m.campo!];
    const ns = registros.map((x) => x.valores[m.campo!]).filter((v) => !faltaNaConta(c, v)) as number[];
    if (ns.length === 0) r[m.nome] = null;
    else if (m.calculo === "somar") r[m.nome] = arredondar(somar(ns));
    else if (m.calculo === "media") r[m.nome] = arredondar(somar(ns) / ns.length);
    else r[m.nome] = ns.reduce((x, y) => (m.calculo === "minimo" ? Math.min(x, y) : Math.max(x, y)));
  }
  return r;
}

function chaveDoGrupo(c: Campo, v: unknown, por?: string | null): { chave: string; rotulo: string } {
  if (vazio(v)) return { chave: "~", rotulo: "(sem preenchimento)" };
  if (c.tipo === "sim_nao") return { chave: String(v), rotulo: v ? "sim" : "não" };
  const s = String(v);
  if (c.tipo !== "data") return { chave: normalizar(s), rotulo: s };
  const [ano, mes] = s.split("-");
  if (por === "ano") return { chave: ano, rotulo: ano };
  if (por === "trimestre") {
    const tri = Math.ceil(Number(mes) / 3);
    return { chave: `${ano}-${tri}`, rotulo: `${tri}º trimestre de ${ano}` };
  }
  if (por === "dia") return { chave: s, rotulo: dataBR(s) };
  return { chave: `${ano}-${mes}`, rotulo: `${mes}/${ano}` };
}

// ---------------------------------------------------------------------------
// Lacunas
// ---------------------------------------------------------------------------
function lacuna(f: Fonte, campo: string, explicacao: string, faltando: Registro[], de: number): Lacuna {
  return {
    campo,
    explicacao,
    quantidade: faltando.length,
    de,
    registros: faltando.slice(0, MAX_NOMES_NA_LACUNA).map((r) => ({
      id: String(r.cru.id),
      nome: String(r.valores[f.rotulo] ?? "sem nome"),
      link: f.link(r.cru),
    })),
  };
}

function acharLacunas(f: Fonte, testes: Teste[], medidas: Medida[], todos: Registro[], dentro: Registro[]): Lacuna[] {
  const lacunas: Lacuna[] = [];

  // 1) Entrou no filtro, mas não tem o número da conta.
  for (const campo of new Set(medidas.map((m) => m.campo!))) {
    const c = f.campos[campo];
    const faltando = dentro.filter(
      (r) => faltaNaConta(c, r.valores[campo]) && (!c.esperadoQuando || c.esperadoQuando(r.valores))
    );
    if (faltando.length > 0) {
      lacunas.push(
        lacuna(
          f,
          campo,
          faltando.length === 1
            ? `1 de ${contar(dentro.length, f)} está sem ${legivel(campo)} e não entrou no cálculo.`
            : `${faltando.length} de ${contar(dentro.length, f)} estão sem ${legivel(campo)} e não entraram no cálculo.`,
          faltando,
          dentro.length
        )
      );
    }
  }

  // 2) Ficou fora do filtro só porque a data ou o número do filtro não foi preenchido.
  const porCampo = new Map<string, Teste[]>();
  for (const t of testes) {
    if (t.exigeValor && (t.campo.tipo === "data" || numerico(t.campo))) {
      porCampo.set(t.filtro.campo, [...(porCampo.get(t.filtro.campo) ?? []), t]);
    }
  }
  for (const [campo, doCampo] of porCampo) {
    const c = f.campos[campo];
    const outros = testes.filter((t) => !doCampo.includes(t));
    const faltando = todos.filter(
      (r) =>
        vazio(r.valores[campo]) &&
        (!c.esperadoQuando || c.esperadoQuando(r.valores)) &&
        outros.every((t) => t.passa(r.valores[t.filtro.campo]))
    );
    if (faltando.length > 0) {
      lacunas.push(
        lacuna(
          f,
          campo,
          faltando.length === 1
            ? `1 ${f.singular} está sem ${legivel(campo)}, então não dá para saber se entra na conta. Ficou de fora.`
            : `${contar(faltando.length, f)} estão sem ${legivel(campo)}, então não dá para saber se entram na conta. Ficaram de fora.`,
          faltando,
          dentro.length + faltando.length
        )
      );
    }
  }
  return lacunas;
}

// ---------------------------------------------------------------------------
// Consulta
// ---------------------------------------------------------------------------
export async function consultarDados(
  /** `app`: endereço do app, para o link abrir fora dele. `semFolha`: aplicativo externo não consulta salário, nem quando o usuário vê no app. */
  ctx: {
    db: SupabaseClient;
    empresaId: string;
    hoje?: string;
    semFolha?: boolean;
    app?: string;
    /** Relações cujo nome não pode sair (acesso desligado para o app conectado). */
    semRelacoes?: ReadonlySet<string>;
  },
  bruto: unknown
): Promise<ResultadoConsulta> {
  const comApp = (link: string) => `${ctx.app ?? ""}${link}`;
  const lido = ArgsConsulta.safeParse(bruto);
  if (!lido.success) {
    const i = lido.error.issues[0];
    throw new ErroDeConsulta(`Entrada inválida em "${i.path.join(".") || "consulta"}": ${i.message}`);
  }
  const a = lido.data;
  const f = Object.hasOwn(FONTES, a.fonte) ? FONTES[a.fonte] : undefined;
  if (!f) throw new ErroDeConsulta(`"${a.fonte}" não existe. Fontes: ${NOMES_DAS_FONTES.join(", ")}.`);
  const hoje = ctx.hoje ?? hojeNoEscritorio();

  // Tudo que o modelo pediu é conferido antes de tocar o banco.
  let testes = a.filtros.map((x) => montarFiltro(f, a.fonte, x));
  const medidas = montarMedidas(f, a);
  for (const g of a.agrupar_por) campoDe(f, a.fonte, g.campo);
  const listar = a.listar;
  if (listar)
    [...listar.campos, ...(listar.ordenar_por ? [listar.ordenar_por] : [])].forEach((c) => campoDe(f, a.fonte, c));
  const usados = new Set([
    ...a.filtros.map((x) => x.campo),
    ...medidas.map((m) => m.campo!),
    ...a.agrupar_por.map((g) => g.campo),
    ...(listar?.campos ?? []),
    ...(listar?.ordenar_por ? [listar.ordenar_por] : []),
    ...(f.unidade ? [f.unidade.campo] : []),
    ...(f.entradaESaida ? ["tipo"] : []),
  ]);
  const negada = [...usados, f.rotulo].map((n) => f.campos[n]?.nomeDe).find((r) => r && ctx.semRelacoes?.has(r));
  if (negada) throw new ErroDeConsulta(`Esta consulta usa dados de ${negada}, sem acesso para este app.`);
  await exigirAcesso(ctx.db, f, [...usados], ctx.semFolha);

  const todos = await carregar(ctx.db, ctx.empresaId, f, usados, hoje);
  // "Aurora" para a "Obra Aurora": nome que não existe por inteiro vira busca por parte do texto.
  testes = testes.map((t) =>
    t.filtro.op === "igual" && t.campo.tipo === "texto" && !todos.some((r) => t.passa(r.valores[t.filtro.campo]))
      ? montarFiltro(f, a.fonte, { ...t.filtro, op: "contem" })
      : t
  );
  const dentro = todos.filter((r) => testes.every((t) => t.passa(r.valores[t.filtro.campo])));

  // Agrupar libera a consulta, mas o total geral continuaria somando o que não se soma: ele não sai.
  let totalNaoSeSoma = false;

  // Metro com quilo não se soma.
  if (f.unidade && medidas.some((m) => f.unidade!.medidas.includes(m.campo!))) {
    const { campo } = f.unidade;
    const distintas = new Set(dentro.map((r) => normalizar(r.valores[campo])));
    totalNaoSeSoma ||= distintas.size > 1;
    if (distintas.size > 1 && !a.agrupar_por.some((g) => g.campo === campo)) {
      throw new ErroDeConsulta(
        `Há mais de um valor em "${campo}" e não dá para somar tudo junto: agrupe por "${campo}".`
      );
    }
  }
  // Entrada com saída também não.
  if (f.entradaESaida && medidas.length > 0) {
    const distintos = new Set(dentro.map((r) => normalizar(r.valores.tipo)));
    totalNaoSeSoma ||= distintos.size > 1;
    if (distintos.size > 1 && !a.agrupar_por.some((g) => g.campo === "tipo")) {
      throw new ErroDeConsulta(`Há ${[...distintos].join(" e ")} misturados: filtre ou agrupe por "tipo".`);
    }
  }

  const frases = [...testes.map((t) => t.frase), ...(f.sempre ? [f.sempre.explicacao] : [])];
  const resultado: ResultadoConsulta = {
    fonte: a.fonte,
    criterio: `${f.titulo}: ${frases.length ? frases.join("; ") : "todos os cadastrados"}`,
    total: dentro.length,
    medidas: totalNaoSeSoma ? {} : medir(f, medidas, dentro),
    lacunas: acharLacunas(f, testes, medidas, todos, dentro).map((l) => ({
      ...l,
      registros: l.registros.map((r) => ({ ...r, link: comApp(r.link) })),
    })),
  };

  const porParte = testes.filter((t) => t.filtro.op === "contem").map((t) => t.filtro.campo);
  if (dentro.length > 0 && porParte.length > 0) {
    resultado.encontrados = Object.fromEntries(
      porParte.map((c) => [c, [...new Set(dentro.map((r) => String(r.valores[c])))].slice(0, 5)])
    );
  }

  if (dentro.length === 0 && testes.length > 0) {
    resultado.sem_cada_filtro = testes.map((t) => ({
      filtro: t.frase,
      total: todos.filter((r) => testes.every((x) => x === t || x.passa(r.valores[x.filtro.campo]))).length,
    }));
  }

  if (f.entradaESaida && medidas.length > 0 && a.agrupar_por.length === 1 && a.agrupar_por[0].campo === "tipo") {
    const [entrada, saida] = f.entradaESaida;
    const doTipo = (tipo: string) => dentro.filter((r) => normalizar(r.valores.tipo) === tipo);
    const [mais, menos] = [medir(f, medidas, doTipo(entrada)), medir(f, medidas, doTipo(saida))];
    const somas = medidas.filter((m) => m.calculo === "somar" && !f.unidade?.medidas.includes(m.campo!));
    if (somas.length > 0) {
      resultado.diferenca = Object.fromEntries(
        somas.map((m) => [
          `${entrada} menos ${saida} (${legivel(m.campo!)})`,
          arredondar(somar([mais[m.nome] ?? 0, -(menos[m.nome] ?? 0)])),
        ])
      );
    }
  }

  if (a.agrupar_por.length > 0) {
    const grupos = new Map<string, { ordem: string; grupo: Record<string, string>; registros: Registro[] }>();
    for (const r of dentro) {
      const partes = a.agrupar_por.map((g) => ({
        campo: g.campo,
        ...chaveDoGrupo(f.campos[g.campo], r.valores[g.campo], g.por),
      }));
      const chave = JSON.stringify(partes.map((p) => p.chave));
      const g = grupos.get(chave) ?? {
        ordem: partes.map((p) => p.chave).join(" "),
        grupo: Object.fromEntries(partes.map((p) => [p.campo, p.rotulo])),
        registros: [],
      };
      g.registros.push(r);
      grupos.set(chave, g);
    }
    const prontos = [...grupos.values()].map((g) => ({
      ordem: g.ordem,
      grupo: g.grupo,
      total: g.registros.length,
      medidas: medir(f, medidas, g.registros),
    }));
    const porData = f.campos[a.agrupar_por[0].campo].tipo === "data";
    const principal = medidas[0]?.nome;
    prontos.sort((x, y) =>
      porData
        ? x.ordem.localeCompare(y.ordem)
        : (principal ? Number(y.medidas[principal] ?? 0) - Number(x.medidas[principal] ?? 0) : 0) || y.total - x.total
    );
    resultado.grupos = prontos.slice(0, MAX_GRUPOS).map(({ ordem: _ordem, ...g }) => g);
    if (prontos.length > MAX_GRUPOS) resultado.grupos_omitidos = prontos.length - MAX_GRUPOS;
  }

  if (listar) {
    const ordenar = listar.ordenar_por;
    const linhas = [...dentro];
    if (ordenar) {
      const sinal = listar.ordem === "decrescente" ? -1 : 1;
      linhas.sort((x, y) => {
        const [p, q] = [x.valores[ordenar], y.valores[ordenar]];
        if (vazio(p) || vazio(q)) return Number(vazio(p)) - Number(vazio(q)); // vazio sempre no fim
        if (typeof p === "number" && typeof q === "number") return sinal * (p - q);
        return sinal * String(p).localeCompare(String(q), "pt-BR");
      });
    }
    const campos = [...new Set([f.rotulo, ...listar.campos])];
    resultado.linhas = linhas.slice(0, listar.limite).map((r) => ({
      ...Object.fromEntries(campos.map((c) => [c, r.valores[c] ?? null])),
      link: comApp(f.link(r.cru)),
    }));
    resultado.mostrando = resultado.linhas.length;
  }
  return resultado;
}
