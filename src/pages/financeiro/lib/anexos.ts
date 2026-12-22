import { comprimirFoto } from "@/lib/comprimirFoto";

/** Mesmos limites do banco e do bucket (SPEC 199). */
export const ANEXO_MAX_BYTES = 10 * 1024 * 1024;
export const ANEXO_ACCEPT = "image/*,application/pdf";
const EXTENSAO: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type TipoAnexo = "comprovante" | "nota_fiscal" | "boleto" | "outro";
export const TIPOS_ANEXO: { value: TipoAnexo; label: string }[] = [
  { value: "comprovante", label: "Comprovante" },
  { value: "nota_fiscal", label: "Nota fiscal" },
  { value: "boleto", label: "Boleto" },
  { value: "outro", label: "Outro" },
];

/** Arquivo escolhido que ainda não subiu. */
export interface AnexoPendente {
  id: string;
  arquivo: File;
  tipo: TipoAnexo;
}

/** O nome do arquivo costuma dizer o que ele é; sem pista, vale a situação do lançamento. */
export function palpiteTipo(nome: string, pago: boolean): TipoAnexo {
  const n = nome.toLowerCase();
  if (/boleto/.test(n)) return "boleto";
  if (/nota|danfe|(^|[^a-z])nf(s?e)?([^a-z]|$)/.test(n)) return "nota_fiscal";
  if (/comprov|recibo|pix|transfer/.test(n)) return "comprovante";
  return pago ? "comprovante" : "nota_fiscal";
}

/** Motivo da recusa, ou null se serve. Foto grande passa: é reduzida antes de subir. */
export function erroDoArquivo(arquivo: File): string | null {
  const imagem = arquivo.type.startsWith("image/");
  if (!imagem && arquivo.type !== "application/pdf") return `"${arquivo.name}" não é foto nem PDF.`;
  if (arquivo.size === 0) return `"${arquivo.name}" está vazio.`;
  if (!imagem && arquivo.size > ANEXO_MAX_BYTES) return `"${arquivo.name}" passa de 10 MB.`;
  return null;
}

export interface ArquivoPronto {
  corpo: Blob;
  mime: string;
  extensao: string;
}

/** Foto vai reduzida (sobe rápido no 4G); se o aparelho não consegue reduzir, vai a original. */
export async function prepararArquivo(arquivo: File): Promise<ArquivoPronto> {
  let corpo: Blob = arquivo;
  if (arquivo.type.startsWith("image/")) {
    try {
      const menor = await comprimirFoto(arquivo);
      if (menor.size < arquivo.size || !EXTENSAO[arquivo.type]) corpo = menor;
    } catch {
      // Sem suporte ao formato no navegador: segue com a original, se o formato for aceito.
    }
  }
  const mime = corpo === arquivo ? arquivo.type : "image/jpeg";
  const extensao = EXTENSAO[mime];
  if (!extensao) throw new Error(`Não deu para ler "${arquivo.name}". Envie em JPG, PNG ou PDF.`);
  if (corpo.size > ANEXO_MAX_BYTES) throw new Error(`"${arquivo.name}" passa de 10 MB.`);
  return { corpo, mime, extensao };
}

/** A nota é da compra inteira: em lançamento parcelado ela aparece em todas as parcelas. */
export function grupoDoAnexo(tipo: TipoAnexo, grupoParcela: string | null | undefined): string | null {
  return tipo === "nota_fiscal" ? (grupoParcela ?? null) : null;
}
