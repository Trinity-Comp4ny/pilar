import { parseDataBR, type LinhaExtrato } from "./importFinanceiro";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TRANSACTIONS = 1000;

/** OFX 1.x (SGML) and 2.x (XML), without resolving external entities. */
function field(block: string, tag: string): string {
  return (block.match(new RegExp("<" + tag + ">\\s*([^<]*)", "i"))?.[1] ?? "").trim();
}

function decodeDescription(value: string): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return value
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => entities[name])
    .replace(/\s+/g, " ")
    .trim();
}

export function ofxParaLinhas(bytes: ArrayBuffer): { linhas: LinhaExtrato[]; avisos: string[] } {
  if (bytes.byteLength > MAX_BYTES) throw new Error("Extrato OFX excede 5 MB.");
  const header = new TextDecoder("windows-1252").decode(bytes.slice(0, 1024));
  const legacy = /(?:CHARSET\s*:\s*(?:1252|ISO-8859-1)|encoding\s*=\s*["'](?:windows-1252|ISO-8859-1)["'])/i.test(
    header
  );
  let text: string;
  try {
    text = new TextDecoder(legacy ? "windows-1252" : "utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  if (!/<OFX\s*>/i.test(text) || !/<\/OFX\s*>/i.test(text) || /<!\s*(DOCTYPE|ENTITY)/i.test(text)) {
    throw new Error("Arquivo OFX inválido ou não suportado.");
  }
  if (/<CCSTMTRS\s*>/i.test(text)) throw new Error("OFX de cartão não suportado. Use um extrato bancário.");
  const statements = [...text.matchAll(/<STMTRS\s*>([\s\S]*?)<\/STMTRS\s*>/gi)];
  if (statements.length !== 1) throw new Error("Use um OFX de uma única conta bancária.");
  const statement = statements[0][1];
  if (field(statement, "CURDEF").toUpperCase() !== "BRL")
    throw new Error("A importação OFX aceita apenas extratos em BRL.");
  const lists = [...statement.matchAll(/<BANKTRANLIST\s*>([\s\S]*?)<\/BANKTRANLIST\s*>/gi)];
  if (lists.length !== 1) throw new Error("Lista de movimentações OFX inválida.");
  const list = lists[0][1];
  const blocks = [...list.matchAll(/<STMTTRN\s*>([\s\S]*?)<\/STMTTRN\s*>/gi)];
  if (blocks.length !== (list.match(/<STMTTRN\s*>/gi) ?? []).length) throw new Error("Movimentações OFX incompletas.");
  if (blocks.length > MAX_TRANSACTIONS) throw new Error("Extrato OFX excede 1.000 movimentações. Divida o período.");
  const linhas: LinhaExtrato[] = [];
  const avisos: string[] = [];
  const ids = new Map<string, string>();
  for (const [i, [, block]] of blocks.entries()) {
    const rawDate = field(block, "DTPOSTED");
    const date = rawDate.match(/^(\d{4})(\d{2})(\d{2})(?:\d{6}(?:\.\d+)?(?:\[[^\]]+\])?)?$/);
    const data = date ? parseDataBR(date.slice(1, 4).join("-")) : null;
    const rawAmount = field(block, "TRNAMT");
    const amount = /^[+-]?\d+(?:\.\d{1,2})?$/.test(rawAmount) ? Number(rawAmount) : NaN;
    const descricao = decodeDescription(field(block, "MEMO") || field(block, "NAME"));
    if (!data || !Number.isSafeInteger(Math.round(amount * 100)) || amount === 0 || !descricao) {
      avisos.push(`Movimentação ${i + 1} ignorada: data, valor ou descrição inválida.`);
      continue;
    }
    const id = field(block, "FITID");
    const fingerprint = JSON.stringify([data, amount, descricao]);
    if (id && ids.has(id)) {
      if (ids.get(id) !== fingerprint) throw new Error("OFX contém identificadores de movimentações conflitantes.");
      avisos.push(`Movimentação ${i + 1} repetida no OFX e ignorada.`);
      continue;
    }
    if (id) ids.set(id, fingerprint);
    linhas.push({ data, descricao, valorComSinal: amount });
  }
  return { linhas, avisos };
}
