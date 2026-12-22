import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PontoStatus } from "@/components/StatusBadge";
import type { CompanyData } from "../types";
import { situacaoDaEmpresa } from "../types";
import { useObjectUrl } from "@/pages/company/hooks/useObjectUrl";

interface CompanySummaryCardProps {
  companyData: CompanyData;
  usersCount: number;
  editingCompany: boolean;
  pendingLogoFile: File | null;
  onLogoPreview: () => void;
}

export function CompanySummaryCard({
  companyData,
  usersCount,
  editingCompany,
  pendingLogoFile,
  onLogoPreview,
}: CompanySummaryCardProps) {
  const previaLogo = useObjectUrl(pendingLogoFile);
  const situacao = situacaoDaEmpresa(companyData.status);
  const openPreview = () => {
    if (pendingLogoFile || companyData.logoUrl) onLogoPreview();
  };

  return (
    <Card className={"overflow-hidden border border-border " + (editingCompany ? "ring-1 ring-brand/25" : "")}>
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <div
            role="button"
            tabIndex={0}
            className="flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-border bg-muted"
            onClick={openPreview}
            onKeyDown={(e) => {
              if (e.key === "Enter") openPreview();
            }}
          >
            {pendingLogoFile ? (
              <img src={previaLogo ?? undefined} alt="Logo (prévia)" className="h-full w-full object-contain p-2" />
            ) : companyData.logoUrl ? (
              <img src={companyData.logoUrl} alt="Logo" className="h-full w-full object-contain p-2" />
            ) : (
              <span className="text-xs text-muted-foreground">Sem logo</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold text-ink">{companyData.nomeEmpresa || "Empresa"}</p>
            <PontoStatus tom={situacao.tom}>{situacao.label}</PontoStatus>
          </div>
          <Link
            to="/gestao/equipe"
            className="inline-flex shrink-0 items-center gap-1 text-sm text-ink hover:underline"
          >
            <span className="tabular-nums">{usersCount}</span> · Ver equipe
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
