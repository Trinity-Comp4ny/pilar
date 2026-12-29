import { supabase } from "@/integrations/supabase/client";
import { BUCKET_FOTO_REGISTRO } from "@/lib/registrosObra";
import type { FotoPronta } from "./pdf";

const LADO_NO_PDF = 1100;
/** Proporção da faixa da foto na capa (182 x 86 mm). */
const PROPORCAO_DA_CAPA = 182 / 86;

/** Endereço temporário de cada foto. As que não abriram ficam de fora do mapa. */
export async function assinarFotos(paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  const { data, error } = await supabase.storage.from(BUCKET_FOTO_REGISTRO).createSignedUrls(paths, 3600);
  if (error || !data) throw error ?? new Error("Não deu para abrir as fotos");
  return new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

/** Reduz para o tamanho em que sai no papel: 40 fotos em tamanho original passariam de 15 MB. */
async function reduzir(url: string, proporcao?: number): Promise<FotoPronta> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Foto não abriu");
  const imagem = await createImageBitmap(await res.blob());
  let { width: w, height: h } = imagem;
  if (proporcao) [w, h] = w / h > proporcao ? [h * proporcao, h] : [w, w / proporcao];
  const escala = Math.min(1, LADO_NO_PDF / Math.max(w, h));
  const tela = document.createElement("canvas");
  tela.width = Math.round(w * escala);
  tela.height = Math.round(h * escala);
  const ctx = tela.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a imagem");
  ctx.drawImage(imagem, (imagem.width - w) / 2, (imagem.height - h) / 2, w, h, 0, 0, tela.width, tela.height);
  imagem.close();
  return { dataUrl: tela.toDataURL("image/jpeg", 0.78), largura: tela.width, altura: tela.height };
}

export type AssinarFotos = (paths: string[]) => Promise<Map<string, string>>;

/** Todas as fotos do PDF. Uma que falha derruba tudo: documento de entrega não sai faltando foto sem avisar. */
export async function carregarFotos(paths: string[], capa: string | null, assinar: AssinarFotos = assinarFotos) {
  const unicas = [...new Set(paths)];
  const urls = await assinar([...new Set([...unicas, ...(capa ? [capa] : [])])]);
  const prontas = new Map<string, FotoPronta>();
  const abrir = async (path: string, proporcao?: number) => {
    const url = urls.get(path);
    if (!url) throw new Error("Foto não abriu");
    return reduzir(url, proporcao);
  };
  // De quatro em quatro: rede de canteiro não aguenta tudo junto.
  for (let i = 0; i < unicas.length; i += 4) {
    const lote = unicas.slice(i, i + 4);
    const abertas = await Promise.all(lote.map((p) => abrir(p)));
    lote.forEach((p, n) => prontas.set(p, abertas[n]));
  }
  return { fotos: prontas, capa: capa ? await abrir(capa, PROPORCAO_DA_CAPA) : null };
}
