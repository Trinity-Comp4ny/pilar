import { useState } from "react";
import { toast } from "sonner";
import { carregarLogo, nomeDoPdf } from "@/lib/pdfMarca";
import { montarPassaporte, type DadosPassaporte, type ObraDoPassaporte } from "@/lib/passaporte/conteudo";
import { carregarFotos, type AssinarFotos } from "@/lib/passaporte/fotos";
import { gerarPassaportePdf, type PlantaDoPdf } from "@/lib/passaporte/pdf";

interface Entrada {
  obra: ObraDoPassaporte;
  dados: DadosPassaporte;
  /** Função quando a planta só é buscada na hora de gerar. */
  planta: PlantaDoPdf | null | (() => Promise<PlantaDoPdf | null>);
  empresa: { nome: string; logoUrl?: string | null };
  /** Quem dá o endereço das fotos. O portal do cliente passa o dele: lá não há sessão do escritório. */
  assinar?: AssinarFotos;
}

/** Gera o PDF no aparelho e baixa. A Pilar não guarda o arquivo. */
export function useBaixarPassaporte() {
  const [gerando, setGerando] = useState(false);

  const baixar = async ({ obra, dados, planta, empresa, assinar }: Entrada) => {
    setGerando(true);
    try {
      const conteudo = montarPassaporte(obra, dados);
      const paths = conteudo.ambientes.flatMap((a) => a.fotos.flatMap((g) => g.paths));
      const [logo, imagens, desenho] = await Promise.all([
        carregarLogo(empresa.logoUrl),
        carregarFotos(paths, conteudo.capa, assinar),
        typeof planta === "function" ? planta() : planta,
      ]);
      const pdf = await gerarPassaportePdf({
        conteudo,
        escritorio: { nome: empresa.nome, logo },
        ...imagens,
        planta: desenho,
      });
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
