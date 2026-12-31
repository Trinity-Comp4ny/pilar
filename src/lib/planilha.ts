// Leitura de planilha (Excel ou CSV) no navegador: o arquivo não sobe para servidor nenhum.

export type Celula = string | number | Date | boolean | null | undefined;

/** Texto comparável: sem acento, sem caixa, sem espaço nas pontas. */
export const normalizarCelula = (t: unknown) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

function dataIso(ano: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return d.toISOString().slice(0, 10);
}

/** Aceita Date do Excel, número de série, dd/mm/aaaa, dd-mm-aa e aaaa-mm-dd. */
export function lerData(v: Celula): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    // O Excel entrega a data à meia-noite local: lê pelas partes locais, sem deslocar o dia.
    return dataIso(v.getFullYear(), v.getMonth() + 1, v.getDate());
  }
  if (typeof v === "number") {
    if (v < 20000 || v > 80000) return null; // fora do que é data de obra
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const t = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return dataIso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (m) return dataIso(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

/**
 * Lê CSV sem passar pelo leitor de Excel, que trata "01/03/2026" como 3 de janeiro (formato americano).
 * Aceita ; , ou tab como separador (o do cabeçalho) e campos entre aspas.
 */
export function lerCsv(conteudo: string): string[][] {
  const texto = conteudo.replace(/^\uFEFF/, "");
  const primeira = texto.split(/\r?\n/, 1)[0] ?? "";
  const separador = [";", "\t", ","].reduce((melhor, s) =>
    primeira.split(s).length > primeira.split(melhor).length ? s : melhor
  );
  const linhas: string[][] = [];
  let campo = "";
  let linha: string[] = [];
  let entreAspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreAspas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') entreAspas = false;
      else campo += c;
    } else if (c === '"') entreAspas = true;
    else if (c === separador) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  if (campo !== "" || linha.length > 0) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas;
}

/** Células de cada aba, na ordem do arquivo. CSV é uma aba só. */
export async function lerAbas(arquivo: File, quantas = Infinity): Promise<{ nome: string; linhas: Celula[][] }[]> {
  // CSV não passa pelo leitor de Excel: ele lê 01/03/2026 como 3 de janeiro.
  if (/\.csv$/i.test(arquivo.name)) return [{ nome: "", linhas: lerCsv(await textoDoCsv(arquivo)) }];
  const XLSX = await import("xlsx");
  const livro = XLSX.read(await arquivo.arrayBuffer(), { type: "array", cellDates: true });
  return livro.SheetNames.slice(0, quantas).map((nome) => ({
    nome,
    linhas: XLSX.utils.sheet_to_json<Celula[]>(livro.Sheets[nome], { header: 1, raw: true, defval: "" }),
  }));
}

/** Células da primeira aba. */
export const lerPlanilha = async (arquivo: File): Promise<Celula[][]> => (await lerAbas(arquivo, 1))[0]?.linhas ?? [];

/** O Excel brasileiro salva CSV em Windows-1252: lido como UTF-8, "Início" viraria "In�cio" e não seria achado. */
async function textoDoCsv(arquivo: File): Promise<string> {
  const bytes = await arquivo.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Célula que começa como fórmula vira texto na planilha. */
const celula = (v: string | number) => {
  const s = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Linhas em CSV no formato que o Excel brasileiro abre direto (separado por ponto e vírgula). */
export const emCsv = (linhas: (string | number | { numero: string })[][]) =>
  // Número com sinal (`numero`) não é fórmula: vai sem o apóstrofo de proteção.
  linhas.map((l) => l.map((c) => (typeof c === "object" ? c.numero : celula(c))).join(";")).join("\n");

/** Baixa um modelo em CSV. O BOM faz o Excel abrir os acentos certos. */
export function baixarCsv(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + conteudo], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}
