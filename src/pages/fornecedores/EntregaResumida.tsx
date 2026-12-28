import { PontoStatus } from "@/components/StatusBadge";
import { rotuloAtraso, type ResumoEntregas } from "./entregas";

/** Prometido x real na linha da lista: atraso médio e, se houver, o que já devia ter chegado. */
export function EntregaResumida({ resumo }: { resumo: ResumoEntregas | undefined }) {
  if (!resumo || (resumo.atrasoMedio === null && resumo.atrasadas === 0)) {
    // No cartão do celular não há cabeçalho de coluna: um traço solto não diria nada.
    return <span className="hidden text-muted-foreground md:inline">—</span>;
  }
  const media = resumo.atrasoMedio === null ? null : rotuloAtraso(resumo.atrasoMedio);
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="text-xs text-muted-foreground md:hidden">Entrega x prometido</span>
      {media && <PontoStatus tom={media.tom}>{media.texto}</PontoStatus>}
      {resumo.atrasadas > 0 &&
        (media ? (
          <span className="text-xs text-danger-strong">{resumo.atrasadas} em atraso</span>
        ) : (
          <PontoStatus tom="danger">{`${resumo.atrasadas} em atraso`}</PontoStatus>
        ))}
    </span>
  );
}
