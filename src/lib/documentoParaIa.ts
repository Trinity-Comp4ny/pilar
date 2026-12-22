import { comprimirFoto } from "@/lib/comprimirFoto";
import { blobParaBase64 } from "@/lib/registroUpload";

const MAX_BYTES = 6 * 1024 * 1024;

/** Foto ou PDF no formato que as leituras por IA recebem. A foto vai reduzida; o PDF, como está. */
export async function documentoParaIa(file: File): Promise<{ mime_type: string; arquivo_base64: string }> {
  const pdf = file.type === "application/pdf";
  let blob: Blob;
  try {
    blob = pdf ? file : await comprimirFoto(file);
  } catch {
    throw new Error("Não deu para abrir esse arquivo. Envie uma foto ou um PDF.");
  }
  if (blob.size > MAX_BYTES) throw new Error("Arquivo grande demais. O limite é 6 MB.");
  return { mime_type: pdf ? file.type : "image/jpeg", arquivo_base64: await blobParaBase64(blob) };
}
