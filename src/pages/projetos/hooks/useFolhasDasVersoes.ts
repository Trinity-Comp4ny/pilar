import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { lerArquivoDoDrive } from "@/lib/googleDrive";
import { abrirPdf, desenharFolha } from "@/pages/projetos/lib/pdfFolha";
import { getSafeErrorMessage } from "@/lib/safeError";
import { idNoDrive, mesmaProporcao, sobrepor, type Cor } from "@/pages/projetos/lib/compararRevisoes";
import type { VersaoDocumento } from "@/pages/projetos/lib/documentos";

export type EstadoDoPdf =
  | { fase: "carregando" }
  /** Sem PDF ao alcance: a pessoa escolhe o arquivo. `motivo` só quando houve tentativa. */
  | { fase: "falta"; motivo?: string }
  | { fase: "pronto"; pdf: PDFDocumentProxy };

/** PDF de uma versão: o arquivo escolhido no aparelho ou, se estiver no Drive conectado, o de lá. */
export function usePdfDaVersao(versao: VersaoDocumento, escolhido: File | undefined): EstadoDoPdf {
  const { url } = versao;
  const [lido, setLido] = useState<{ de: string; escolhido?: File; estado: EstadoDoPdf }>();

  useEffect(() => {
    let vivo = true;
    let aberto: PDFDocumentProxy | undefined;
    const guardar = (estado: EstadoDoPdf) => vivo && setLido({ de: url, escolhido, estado });
    const ler = async () => {
      const id = idNoDrive(url);
      if (!escolhido && !id) return guardar({ fase: "falta" });
      try {
        const arquivo = escolhido ?? (await lerArquivoDoDrive(id as string));
        if (!arquivo) return guardar({ fase: "falta", motivo: "Este arquivo do Google não é um PDF." });
        const pdf = await abrirPdf(arquivo);
        if (!vivo) return void pdf.destroy();
        aberto = pdf;
        guardar({ fase: "pronto", pdf });
      } catch (e) {
        const motivo = escolhido
          ? "Não deu para abrir este arquivo. Confira se é um PDF sem senha."
          : getSafeErrorMessage(e, "Não deu para ler o arquivo no Drive.");
        guardar({ fase: "falta", motivo });
      }
    };
    void ler();
    return () => {
      vivo = false;
      void aberto?.destroy();
    };
  }, [url, escolhido]);

  return lido && lido.de === url && lido.escolhido === escolhido ? lido.estado : { fase: "carregando" };
}

export interface FolhasComparadas {
  antes?: HTMLCanvasElement;
  depois?: HTMLCanvasElement;
  /** Só quando as duas folhas têm a mesma proporção. */
  sobreposta?: HTMLCanvasElement;
  mudou: boolean;
}

export interface CoresDaComparacao {
  igual: Cor;
  saiu: Cor;
  entrou: Cor;
}

const pixels = (c: HTMLCanvasElement) =>
  (c.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height).data;

/** Desenha a mesma folha das duas versões e a sobreposição colorida. */
export function useFolhas(antes: EstadoDoPdf, depois: EstadoDoPdf, folha: number, cores: CoresDaComparacao) {
  const pdfAntes = antes.fase === "pronto" ? antes.pdf : undefined;
  const pdfDepois = depois.fase === "pronto" ? depois.pdf : undefined;
  const chave = pdfAntes && pdfDepois ? `${pdfAntes.fingerprints[0]}|${pdfDepois.fingerprints[0]}|${folha}` : "";
  const [feito, setFeito] = useState<{ chave: string; folhas?: FolhasComparadas }>();

  useEffect(() => {
    if (!pdfAntes || !pdfDepois) return;
    let vivo = true;
    const desenhar = async (): Promise<FolhasComparadas> => {
      const nova = folha <= pdfDepois.numPages ? await desenharFolha(pdfDepois, folha) : undefined;
      let velha = folha <= pdfAntes.numPages ? await desenharFolha(pdfAntes, folha) : undefined;
      if (!nova || !velha || !mesmaProporcao(nova, velha)) return { antes: velha, depois: nova, mudou: true };
      if (velha.width !== nova.width || velha.height !== nova.height) {
        velha = await desenharFolha(pdfAntes, folha, { width: nova.width, height: nova.height });
      }
      const r = sobrepor(pixels(velha), pixels(nova), nova.width, nova.height, cores);
      const sobreposta = document.createElement("canvas");
      sobreposta.width = nova.width;
      sobreposta.height = nova.height;
      sobreposta.getContext("2d")?.putImageData(new ImageData(r.pixels, nova.width, nova.height), 0, 0);
      return { antes: velha, depois: nova, sobreposta, mudou: r.mudou };
    };
    desenhar().then(
      (folhas) => vivo && setFeito({ chave, folhas }),
      () => vivo && setFeito({ chave })
    );
    return () => {
      vivo = false;
    };
  }, [pdfAntes, pdfDepois, folha, chave, cores]);

  const doPar = feito?.chave === chave ? feito : undefined;
  return { folhas: doPar?.folhas, desenhando: !!chave && !doPar, erro: !!doPar && !doPar.folhas };
}
