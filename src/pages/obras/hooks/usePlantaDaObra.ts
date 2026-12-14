import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Planta } from "@/pages/obras/lib/planta";
import { BUCKET_PROJETO, type ProjetoArquivo } from "./useObraProjetoArquivos";

/**
 * planta.json da obra, gravado pelo servidor de leitura. A chave muda quando um arquivo muda de situação,
 * então a planta recarrega quando uma leitura termina. Sem leitura pronta: null.
 */
export function usePlantaDaObra(obraId: string, empresaId: string, arquivos: ProjetoArquivo[]) {
  const lido = arquivos.filter((a) => a.status === "pronto" || a.status === "revisar");
  const assinatura = lido
    .map((a) => `${a.id}:${a.status}`)
    .sort()
    .join(",");
  return useQuery({
    queryKey: ["obra_projeto_planta", obraId, assinatura],
    enabled: lido.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Planta | null> => {
      const { data, error } = await supabase.storage
        .from(BUCKET_PROJETO)
        .download(`${empresaId}/${obraId}/planta.json`);
      if (error || !data) return null;
      return JSON.parse(await data.text()) as Planta;
    },
  });
}
