import { useState } from "react";
import { toast } from "sonner";
import { carregarLogo, nomeDoPdf } from "@/lib/pdfMarca";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import { montarPassaporte, type DadosPassaporte } from "./conteudo";
import { carregarFotos } from "./fotos";
import { gerarPassaportePdf, type PlantaDoPdf } from "./pdf";

interface Entrada {
  obra: ObraResumo;
  dados: DadosPassaporte;
  planta: PlantaDoPdf | null;
  empresa: { nome: string; logoUrl?: string | null };
}

/** Gera o PDF no aparelho e baixa. A Pilar não guarda o arquivo. */
export function useBaixarPassaporte() {
  const [gerando, setGerando] = useState(false);

  const baixar = async ({ obra, dados, planta, empresa }: Entrada) => {
    setGerando(true);
    try {
      const conteudo = montarPassaporte(obra, dados);
      const paths = conteudo.ambientes.flatMap((a) => a.fotos.flatMap((g) => g.paths));
      const [logo, imagens] = await Promise.all([carregarLogo(empresa.logoUrl), carregarFotos(paths, conteudo.capa)]);
      const pdf = await gerarPassaportePdf({ conteudo, escritorio: { nome: empresa.nome, logo }, ...imagens, planta });
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = nomeDoPdf("passaporte", obra.nome);
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Passaporte baixado");
    } catch {
      toast.error("Não foi possível gerar o passaporte", {
        description: "Alguma foto não abriu. Confira a conexão e tente de novo.",
      });
    } finally {
      setGerando(false);
    }
  };

  return { baixar, gerando };
}
