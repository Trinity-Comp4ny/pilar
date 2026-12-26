/**
 * Conferência da resposta (SPEC 213). Aqui não há modelo: é código comparando o texto com o que as
 * consultas devolveram. Número ou data que não veio de uma consulta reprova a resposta, e o que
 * falta no cadastro (lacuna) é acrescentado ao texto quando o modelo esquece de dizer.
 */
import { FONTES, legivel } from "../_shared/consulta-dados/catalogo.ts";
import type { ResultadoConsulta } from "../_shared/consulta-dados/motor.ts";
import type { Observacao } from "./investigar.ts";

const ESCALAS: Record<string, number> = { mil: 1e3, milhao: 1e6, milhoes: 1e6, mi: 1e6, bilhao: 1e9, bilhoes: 1e9 };
const NUMERO =
  /(?<![\p{L}\d])(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(?:\s*(mil|milh[aã]o|milh[oõ]es|mi|bilh[aã]o|bilh[oõ]es)(?![\p{L}\d]))?/giu;

type NumeroLido = { texto: string; valor: number; precisao: number };

/** Números escritos em português: "22.897,16", "38,9 mil", "1.050". */
export function lerNumeros(texto: string): NumeroLido[] {
  return [...texto.matchAll(NUMERO)].map((m) => {
    const cru = m[1];
    const milhar = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cru);
    const limpo = milhar ? cru.replace(/\./g, "").replace(",", ".") : cru.replace(",", ".");
    const escala = m[2]
      ? ESCALAS[
          m[2]
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
        ]
      : 1;
    const casas = limpo.split(".")[1]?.length ?? 0;
    return { texto: m[0].trim(), valor: Number(limpo) * escala, precisao: escala / 10 ** casas };
  });
}

type Permitidos = { numeros: number[]; datas: Set<string> };

const DATA_ISO = /\d{4}-\d{2}-\d{2}/g;
const DATA_BR = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g;
const doisDigitos = (s: string) => s.padStart(2, "0");

function juntarTexto(texto: string, p: Permitidos): void {
  let resto = texto.replace(/T\d{2}:\d{2}[\d:.+Z-]*/g, "");
  for (const [iso] of resto.matchAll(DATA_ISO)) p.datas.add(iso);
  for (const [, d, m, a] of resto.matchAll(DATA_BR)) p.datas.add(`${a}-${doisDigitos(m)}-${doisDigitos(d)}`);
  resto = resto.replace(DATA_ISO, " ").replace(DATA_BR, " ");
  for (const n of lerNumeros(resto)) p.numeros.push(n.valor);
}

function coletar(v: unknown, p: Permitidos, chave = ""): void {
  if (chave === "id" || chave === "link" || chave.endsWith("_id")) return; // dígito de UUID não é dado
  if (typeof v === "number") p.numeros.push(Math.abs(v));
  else if (typeof v === "string") juntarTexto(v, p);
  else if (Array.isArray(v)) v.forEach((x) => coletar(x, p));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) coletar(x, p, k);
}

function permitidos(observacoes: Observacao[], pergunta: string, hoje: string): Permitidos {
  const p: Permitidos = { numeros: [], datas: new Set() };
  for (const o of observacoes) {
    if (o.erro) continue;
    coletar(o.args, p);
    coletar(o.resultado, p);
  }
  juntarTexto(pergunta, p);
  juntarTexto(hoje, p);
  // Mês e ano de uma data consultada podem ser citados soltos ("em 2026", "12/2026").
  for (const d of p.datas) p.numeros.push(...d.split("-").map(Number));
  return p;
}

function bate(n: NumeroLido, conhecido: number): boolean {
  if (Math.abs(n.valor - conhecido) < 0.005) return true;
  // Arredondamento só em número grande: "3" não pode passar por 3,4.
  return conhecido >= 100 && Math.abs(n.valor - conhecido) <= n.precisao / 2 && n.precisao <= conhecido / 50;
}

/** Tira do texto o que tem dígito mas não é informação: endereço de link e numeração de lista. */
function soInformacao(texto: string): string {
  return texto.replace(/\]\([^)]*\)/g, "]").replace(/^\s*\d{1,2}[.)]\s/gm, "");
}

/** Números e datas da resposta que nenhuma consulta trouxe. Vazio = tudo confere. */
export function numerosSemOrigem(
  resposta: string,
  observacoes: Observacao[],
  pergunta: string,
  hoje: string
): string[] {
  const p = permitidos(observacoes, pergunta, hoje);
  let texto = soInformacao(resposta);
  const fora: string[] = [];
  for (const [t, d, m, a] of texto.matchAll(DATA_BR)) {
    if (!p.datas.has(`${a}-${doisDigitos(m)}-${doisDigitos(d)}`)) fora.push(t);
  }
  texto = texto.replace(DATA_BR, " ");
  for (const n of lerNumeros(texto)) if (!p.numeros.some((c) => bate(n, c))) fora.push(n.texto);
  return [...new Set(fora)];
}

/** Links da resposta que não vieram das consultas. */
export function linksInventados(resposta: string, observacoes: Observacao[]): string[] {
  const conhecidos = JSON.stringify(observacoes.map((o) => o.resultado ?? null));
  const links = [...resposta.matchAll(/\]\(([^)\s]+)[^)]*\)/g)].map((m) => m[1]);
  return [...new Set(links)].filter((l) => !conhecidos.includes(`"${l}"`));
}

const RECUSA =
  /(n[ãa]o|nem) (h[áa]|existem?|cont[eé]m|cont[êe]m|tenho|temos|encontrei|foi poss[ií]vel|[ée] poss[ií]vel|consigo|posso|consegui|constam?|est[ãa]o? (dispon[ií]ve[il]s?|registrad[oa]s?))|sem (informa[çc][õo]es|dados) (sobre|para)|seria necess[áa]rio registrar/i;

/** A resposta diz que não tem ou não consegue? Serve para conferir a recusa antes de mandar. */
export const pareceRecusa = (resposta: string) => RECUSA.test(resposta);

const ehConsulta = (o: Observacao): o is Observacao & { resultado: ResultadoConsulta } =>
  !o.erro && o.ferramenta === "consultar_dados" && !!o.resultado;

export const consultasFeitas = (observacoes: Observacao[]) => observacoes.filter(ehConsulta).map((o) => o.resultado);

const link = (r: { nome: string; link: string }) => `[${r.nome.replace(/[[\]]/g, "")}](${r.link})`;

function avisoDaLacuna(l: ResultadoConsulta["lacunas"][number]): string {
  const nomes = l.registros.slice(0, 5).map(link).join(", ");
  const resto = l.quantidade - Math.min(5, l.registros.length);
  return `${l.explicacao} ${nomes}${resto > 0 ? ` e mais ${resto}` : ""}.`;
}

/** Consultas cujo resultado aparece na resposta. */
function consultasUsadas(resposta: string, observacoes: Observacao[]): ResultadoConsulta[] {
  const citados = lerNumeros(soInformacao(resposta).replace(DATA_BR, " "));
  const cita = (n: number) => citados.some((c) => bate(c, Math.abs(n)));
  return consultasFeitas(observacoes).filter((r) => {
    const valores = [...Object.values(r.medidas), ...(r.grupos ?? []).flatMap((g) => Object.values(g.medidas))];
    return cita(r.total) || valores.some((v) => v !== null && cita(v));
  });
}

export type Completar = {
  fonte: string;
  campo: string;
  rotulo: string;
  quantidade: number;
  registros: { id: string; nome: string }[];
};

/** O que a pessoa pode preencher ali mesmo: lacunas das consultas usadas, em campo que aceita. */
export function paraCompletar(resposta: string, observacoes: Observacao[]): Completar[] {
  const itens = new Map<string, Completar>();
  for (const r of consultasUsadas(resposta, observacoes)) {
    for (const l of r.lacunas) {
      const chave = `${r.fonte}.${l.campo}`;
      if (itens.has(chave) || !FONTES[r.fonte].campos[l.campo].completavel) continue;
      itens.set(chave, {
        fonte: r.fonte,
        campo: l.campo,
        rotulo: legivel(l.campo),
        quantidade: l.quantidade,
        registros: l.registros.map(({ id, nome }) => ({ id, nome })),
      });
    }
  }
  return [...itens.values()].slice(0, 3);
}

/**
 * Garante que o usuário saiba o que ficou fora da conta. Vale para as consultas cujo resultado
 * aparece na resposta; se o texto já cita algum dos registros que faltam, nada é repetido.
 */
export function acrescentarLacunas(resposta: string, observacoes: Observacao[]): string {
  const avisos = new Set<string>();
  for (const r of consultasUsadas(resposta, observacoes)) {
    // Só conta como dito se algum dos registros aparece: a quantidade pode coincidir com outro número.
    for (const l of r.lacunas) {
      const dita = l.registros.some((x) => resposta.includes(x.link) || resposta.includes(x.nome));
      if (!dita) avisos.add(avisoDaLacuna(l));
    }
  }
  if (avisos.size === 0) return resposta;
  return `${resposta.trim()}\n\n**Atenção ao resultado:**\n${[...avisos].map((a) => `- ${a}`).join("\n")}`;
}

const CALCULO: Record<string, string> = { somar: "soma", media: "média", minimo: "menor", maximo: "maior" };
const nomeDaMedida = (m: string) => {
  const [calculo, ...campo] = m.split("_");
  return `${CALCULO[calculo] ?? calculo} de ${legivel(campo.join("_"))}`;
};
const formatar = (nome: string, v: number | null, dinheiro: boolean) =>
  `${nomeDaMedida(nome)}: ${v === null ? "sem dado" : v.toLocaleString("pt-BR", dinheiro ? { style: "currency", currency: "BRL" } : { maximumFractionDigits: 2 })}`;

/**
 * Resposta montada só por código, para quando o texto do modelo não passa na conferência: os
 * resultados crus das consultas, com critério. Null se não houver consulta aberta para mostrar.
 */
export function respostaDosDados(
  observacoes: Observacao[],
  ehDinheiro: (r: string, m: string) => boolean
): string | null {
  const consultas = consultasFeitas(observacoes);
  if (consultas.length === 0) return null;
  const medidas = (r: ResultadoConsulta, m: Record<string, number | null>) =>
    Object.entries(m).map(([k, v]) => formatar(k, v, ehDinheiro(r.fonte, k)));
  const blocos = consultas.map((r) => {
    const partes = [`**${r.criterio}**`, `- registros: ${r.total}`, ...medidas(r, r.medidas).map((x) => `- ${x}`)];
    for (const g of (r.grupos ?? []).slice(0, 15)) {
      partes.push(
        `- ${Object.values(g.grupo).join(", ")}: ${[`${g.total} registros`, ...medidas(r, g.medidas)].join("; ")}`
      );
    }
    for (const l of (r.linhas ?? []).slice(0, 15)) {
      const [nome] = Object.values(l);
      partes.push(`- ${link({ nome: String(nome ?? "sem nome"), link: String(l.link) })}`);
    }
    for (const l of r.lacunas) partes.push(`- Atenção: ${avisoDaLacuna(l)}`);
    return partes.join("\n");
  });
  return `Este é o resultado direto dos dados da Pilar:\n\n${blocos.join("\n\n")}`;
}

/** Texto interno da consulta que não pode vazar para o usuário. */
const ROBOTICO = /igual a |\bcontendo ["“]|\blacunas?\b|perfil de quem pergunta|leitura consultada|SEM ACESSO/;

/** Trecho que soa como máquina, ou null. */
export const trechoRobotico = (resposta: string) => resposta.match(ROBOTICO)?.[0].trim() ?? null;

/**
 * Ponto de milhar no número que o modelo escreveu corrido ("1450,5" → "1.450,5"). Só com casa
 * decimal, R$ ou m² por perto: "2026" e código de projeto ficam como estão, e link não muda.
 */
export function pontuarMilhar(resposta: string): string {
  const pontuar = (n: string) => n.replace(/\B(?=(\d{3})+$)/g, ".");
  return resposta
    .split(/(\]\([^)]*\))/)
    .map((parte, i) =>
      i % 2 === 1
        ? parte
        : parte
            .replace(/(?<![\d.,])(\d{4,})(?=,\d)/g, pontuar)
            .replace(/(?<=R\$\s?)(\d{4,})(?![\d.])/g, pontuar)
            .replace(/(?<![\d.,])(\d{4,})(?=\s?(?:m²|m2\b|metros quadrados))/g, pontuar)
    )
    .join("");
}

const LIGA_PARTE_E_TODO = /(?<![\p{L}])(?:sendo|dos quais|das quais|dess[ea]s|desse total|incluindo)(?![\p{L}])/iu;

/**
 * "37.488 m² iniciados, sendo 2.220 nos concluídos": os dois números existem, mas um não é parte do
 * outro, porque um concluído pode ter começado no ano anterior. Só é parte quando a segunda consulta
 * repete todos os filtros da primeira. Devolve o trecho, ou null.
 */
export function parteQueNaoEParte(resposta: string, observacoes: Observacao[]): string | null {
  const consultas = observacoes.filter(ehConsulta).filter((c) => !c.resultado.grupos);
  const filtros = (c: Observacao) => ((c.args.filtros as unknown[]) ?? []).map((f) => JSON.stringify(f));
  const tem = (c: (typeof consultas)[number], n: NumeroLido) =>
    [c.resultado.total, ...Object.values(c.resultado.medidas)].some((v) => v !== null && bate(n, Math.abs(v)));

  for (const frase of soInformacao(resposta)
    .replace(DATA_BR, " ")
    .split(/(?<=[.!?])\s|\n/)) {
    const corte = frase.search(LIGA_PARTE_E_TODO);
    if (corte < 0) continue;
    const antes = lerNumeros(frase.slice(0, corte));
    const depois = lerNumeros(frase.slice(corte));
    for (const todo of consultas) {
      for (const parte of consultas) {
        if (todo === parte || todo.resultado.fonte !== parte.resultado.fonte) continue;
        if (filtros(todo).every((f) => filtros(parte).includes(f))) continue;
        const doTodo = antes.some((n) => tem(todo, n) && !tem(parte, n));
        const daParte = depois.some((n) => tem(parte, n) && !tem(todo, n));
        if (doTodo && daParte) return frase.trim();
      }
    }
  }
  return null;
}
