import { KPICard } from "@/components/KPICard";
import { formatNumber } from "@/lib/format";

interface FolhaSummaryCardsProps {
  totalFolha: number;
  peopleCount: number;
  totalUniqueArea: number;
}

export function FolhaSummaryCards({ totalFolha, peopleCount, totalUniqueArea }: FolhaSummaryCardsProps) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
      <KPICard label="Total da Folha" value={totalFolha} subtitle="Fixo + bônus do que foi concluído no mês" />
      <KPICard label="Equipe" value={String(peopleCount)} subtitle="Colaboradores listados" />
      <KPICard
        label="Total Área Projetada"
        value={`${formatNumber(totalUniqueArea)} m²`}
        subtitle="Projetos com disciplina concluída no mês"
      />
    </div>
  );
}
