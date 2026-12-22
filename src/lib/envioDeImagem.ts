import { supabase } from "@/integrations/supabase/client";

/**
 * Logo da empresa e foto de perfil: conferir, encolher, subir e gravar a URL. Fonte única das
 * Configurações, do Portal e do onboarding (SPEC 198).
 */
const MAX_BYTES = 2 * 1024 * 1024;
export const TIPOS_FOTO = ["image/png", "image/jpeg", "image/webp"];
export const TIPOS_LOGO = [...TIPOS_FOTO, "image/svg+xml"];

/** Mensagem de erro para mostrar à pessoa, ou null quando o arquivo serve. */
export function problemaDaImagem(file: File, alvo: "logo" | "foto"): { titulo: string; descricao: string } | null {
  if (!(alvo === "logo" ? TIPOS_LOGO : TIPOS_FOTO).includes(file.type)) {
    const formatos = alvo === "logo" ? "PNG, JPG, WebP ou SVG" : "PNG, JPG ou WebP";
    return { titulo: "Formato inválido", descricao: `Use ${formatos}.` };
  }
  if (file.size > MAX_BYTES) {
    const nome = alvo === "logo" ? "O logo" : "A foto";
    return { titulo: "Arquivo muito grande", descricao: `${nome} deve ter no máximo 2MB.` };
  }
  return null;
}

async function redesenhar(file: File, tipo: string, maxPx: number): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // SVG sem largura declarada chega com 0 em alguns navegadores: vale o tamanho máximo.
    const [largura, altura] = [img.naturalWidth || maxPx, img.naturalHeight || maxPx];
    const escala =
      file.type === "image/svg+xml"
        ? maxPx / Math.max(largura, altura)
        : Math.min(1, maxPx / Math.max(largura, altura));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(largura * escala);
    canvas.height = Math.round(altura * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, 0.85));
    return blob
      ? new File([blob], file.name.replace(/\.\w+$/, `.${blob.type.split("/")[1]}`), { type: blob.type })
      : file;
  } catch {
    // Imagem que o navegador não abre: segue a original, e a conferência de tamanho decide.
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto de celular passa fácil de 2MB: encolhe no aparelho, no formato original (PNG mantém a transparência). */
export async function encolherImagem(file: File): Promise<File> {
  if (file.size <= MAX_BYTES || !TIPOS_FOTO.includes(file.type)) return file;
  return redesenhar(file, file.type, 1024);
}

/**
 * Sobe o logo e grava em `empresas.logo_url`. Devolve a URL pública. SVG e WebP viram PNG: o PDF da proposta só
 * aceita PNG e JPG.
 */
export async function enviarLogo(empresaId: string, original: File): Promise<string> {
  const file = /svg|webp/.test(original.type) ? await redesenhar(original, "image/png", 800) : original;
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const caminho = `${empresaId}/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("company-logos").upload(caminho, file, { upsert: true });
  if (error) throw error;
  const { data } = supabase.storage.from("company-logos").getPublicUrl(caminho);
  const { error: erroAoGravar } = await supabase
    .from("empresas")
    .update({ logo_url: data.publicUrl })
    .eq("id", empresaId);
  if (erroAoGravar) throw erroAoGravar;
  return data.publicUrl;
}

/** Sobe a foto e grava em `profiles.avatar_url`. Devolve a URL pública. */
export async function enviarFoto(userId: string, file: File): Promise<string> {
  // Path fixo por usuário (upsert): a troca substitui a foto anterior em vez de acumular arquivo.
  const caminho = `${userId}/avatar`;
  const { error } = await supabase.storage.from("user-avatars").upload(caminho, file, { upsert: true });
  if (error) throw error;
  const { data } = supabase.storage.from("user-avatars").getPublicUrl(caminho);
  // O path não muda entre envios: sem a querystring, o navegador serviria a foto antiga.
  const url = `${data.publicUrl}?v=${Date.now()}`;
  const { error: erroAoGravar } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", userId);
  if (erroAoGravar) throw erroAoGravar;
  return url;
}
