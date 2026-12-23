import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { lerAmbientes, type AmbienteConferido } from "@/lib/ambientesDoCliente";
import { abrirPdf, desenharFolha } from "@/lib/pdfFolha";
import { lerFolha, pedacoDoPdf } from "../lib/lerPranchas";
import type { FolhaDoArquivo } from "../lib/projetoLido";

/** Ambientes já conferidos desta proposta (SPEC 210). */
export function useProjetoLido(propostaId: string | null) {
  return useQuery({
    queryKey: ["proposta-projeto-lido", propostaId],
    enabled: !!propostaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposta_projeto_lido")
        .select("ambientes")
        .eq("proposta_id", propostaId!)
        .maybeSingle();
      if (error) throw error;
      return lerAmbientes(data?.ambientes);
    },
  });
}

export function useSalvarProjetoLido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (p: { propostaId: string; ambientes: AmbienteConferido[] }) => {
      const { error } = await supabase
        .from("proposta_projeto_lido")
        .upsert({ proposta_id: p.propostaId, ambientes: p.ambientes as unknown as Json });
      if (error) throw error;
    },
    onSuccess: (_, p) => queryClient.setQueryData(["proposta-projeto-lido", p.propostaId], p.ambientes),
  });
}

/** Prancha grande demora a abrir; caderno maior que isso costuma ser memorial, não projeto. */
const MAX_FOLHAS = 40;

export interface Leitura {
  folhas: FolhaDoArquivo[];
  /** Folha em leitura, para a pessoa ver que anda. */
  lendo: { arquivo: string; folha: number; total: number } | null;
  avisos: string[];
}

/** Abre os PDFs no aparelho e lê folha por folha. Nada é enviado. */
export function useLerPdfs() {
  const [leitura, setLeitura] = useState<Leitura>({ folhas: [], lendo: null, avisos: [] });
  const pdfs = useRef(new Map<string, PDFDocumentProxy>());
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    const abertos = pdfs.current;
    return () => {
      vivo.current = false;
      abertos.forEach((p) => void p.loadingTask.destroy());
      abertos.clear();
    };
  }, []);

  const ler = useCallback(async (arquivos: File[]): Promise<FolhaDoArquivo[]> => {
    const novas: FolhaDoArquivo[] = [];
    const avisos: string[] = [];
    for (const arquivo of arquivos) {
      const nome = arquivo.name;
      if (pdfs.current.has(nome)) {
        avisos.push(`${nome} já foi lido.`);
        continue;
      }
      try {
        const pdf = await abrirPdf(arquivo);
        if (!vivo.current) {
          void pdf.loadingTask.destroy();
          return novas;
        }
        pdfs.current.set(nome, pdf);
        const total = Math.min(pdf.numPages, MAX_FOLHAS);
        if (pdf.numPages > MAX_FOLHAS) avisos.push(`${nome}: li as ${MAX_FOLHAS} primeiras de ${pdf.numPages} folhas.`);
        for (let folha = 1; folha <= total; folha++) {
          setLeitura((l) => ({ ...l, lendo: { arquivo: nome, folha, total } }));
          const pagina = await pdf.getPage(folha);
          const { width, height, transform } = pagina.getViewport({ scale: 1 });
          const { items } = await pagina.getTextContent();
          if (!vivo.current) return novas;
          const pedacos = items.flatMap((i) => ("str" in i ? (pedacoDoPdf(i, transform) ?? []) : []));
          novas.push({ arquivo: nome, folha, ...lerFolha(pedacos, { largura: width, altura: height }) });
        }
      } catch (e) {
        const senha = e instanceof Error && e.name === "PasswordException";
        avisos.push(senha ? `${nome} tem senha. Salve uma cópia sem senha.` : `Não consegui abrir ${nome}.`);
      }
    }
    if (vivo.current) setLeitura((l) => ({ folhas: [...l.folhas, ...novas], lendo: null, avisos }));
    return novas;
  }, []);

  const desenhar = useCallback(async (arquivo: string, folha: number) => {
    const pdf = pdfs.current.get(arquivo);
    return pdf ? desenharFolha(pdf, folha) : null;
  }, []);

  return { ...leitura, ler, desenhar };
}
