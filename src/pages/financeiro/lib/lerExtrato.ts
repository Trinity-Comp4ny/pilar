import { csvParaLinhas, type LinhaExtrato } from "./importFinanceiro";
import { ofxParaLinhas } from "./importFinanceiroOfx";
import { planilhaParaCsv } from "./importFinanceiroPlanilha";

const LIMITE_BYTES = 5 * 1024 * 1024;

export type ExtratoLido = { linhas: LinhaExtrato[]; avisos: string[]; hash: string };

const extensao = (nome: string) => nome.split(".").pop()?.toLowerCase() ?? "";

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const resumo = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(resumo)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Lê o extrato no navegador: OFX, CSV e planilha por regra. PDF vira texto aqui e só o texto vai
 * para a leitura por IA (`lerPdf`), que é quem conhece o layout de cada banco.
 */
export async function lerExtrato(file: File, lerPdf: (file: File) => Promise<Omit<ExtratoLido, "hash">>) {
  if (file.size > LIMITE_BYTES) throw new Error("O arquivo passa de 5 MB. Exporte um período menor.");
  const bytes = await file.arrayBuffer();
  const ext = extensao(file.name);
  let lido: Omit<ExtratoLido, "hash">;
  if (ext === "ofx") lido = ofxParaLinhas(bytes);
  else if (ext === "pdf") lido = await lerPdf(file);
  else if (ext === "xlsx" || ext === "xls") {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(bytes, { type: "array", cellDates: true });
    lido = csvParaLinhas(planilhaParaCsv(XLSX, wb.Sheets[wb.SheetNames[0]]));
  } else lido = csvParaLinhas(await file.text());
  if (lido.linhas.length === 0) {
    throw new Error(lido.avisos[0] ?? "Não encontrei movimentações com data, descrição e valor.");
  }
  return { ...lido, hash: await sha256(bytes) };
}
