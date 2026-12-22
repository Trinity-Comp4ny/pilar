import { useNavigate } from "react-router-dom";
import { SectionTabs } from "@/components/SectionTabs";
import { usePermissions } from "@/hooks/usePermissions";

const ROTAS = { projeto: "/projetos/fluxos", obra: "/obras/fluxos" } as const;

/** Fluxos de projeto e de obra lado a lado. Quem só tem um dos módulos não vê abas. */
export function AbasDeFluxo({ atual }: { atual: keyof typeof ROTAS }) {
  const navigate = useNavigate();
  const { can } = usePermissions();
  if (!can("projetos", "view") || !can("obras", "view")) return null;
  return (
    <SectionTabs
      ariaLabel="Tipo de fluxo"
      tabs={[
        { id: "projeto", label: "Projeto" },
        { id: "obra", label: "Obra" },
      ]}
      value={atual}
      onValueChange={(id) => navigate(ROTAS[id as keyof typeof ROTAS])}
    />
  );
}
