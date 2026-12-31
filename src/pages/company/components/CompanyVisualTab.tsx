import { CampoArquivo } from "@/components/arquivo/AreaDeSoltar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Upload, Maximize2 } from "lucide-react";
import type { CompanyData } from "../types";
import { useObjectUrl } from "@/pages/company/hooks/useObjectUrl";

interface CompanyVisualTabProps {
  companyData: CompanyData;
  editing: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  pendingLogoFile: File | null;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  onLogoFile: (arquivo: File) => void;
  onLogoPreview: () => void;
}

export function CompanyVisualTab({
  companyData,
  editing,
  isAdmin,
  isLoading,
  pendingLogoFile,
  onEdit,
  onCancel,
  onSave,
  onLogoFile,
  onLogoPreview,
}: CompanyVisualTabProps) {
  const previaLogo = useObjectUrl(pendingLogoFile);
  const openPreview = () => {
    if (pendingLogoFile || companyData.logoUrl) onLogoPreview();
  };

  return (
    <Card className={"border border-border " + (editing ? "ring-1 ring-brand/25" : "")}>
      <CardHeader className={"flex flex-row items-center justify-between " + (editing ? "bg-brand/5" : "")}>
        <div>
          <CardTitle className="text-base">Logo da empresa</CardTitle>
          <CardDescription className="mt-1">Aparece nas propostas e nos documentos gerados</CardDescription>
        </div>
        {!editing ? (
          <Button onClick={onEdit} variant="brand" disabled={!isAdmin || isLoading}>
            Editar
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" onClick={onCancel}>
              Cancelar
            </Button>
            <Button onClick={onSave} variant="brand">
              Salvar
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <Label className="flex items-center gap-2">
              <Upload size={14} />
              Logo da Empresa
            </Label>
            <CampoArquivo
              accept="image/*"
              rotulo="Escolher imagem"
              nome="Logo da empresa"
              disabled={!editing}
              onArquivos={([a]) => onLogoFile(a)}
            />
            <p className="text-xs text-muted-foreground">Recomendado: PNG/SVG com fundo transparente.</p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <Label>Pré-visualização</Label>
              {(pendingLogoFile || companyData.logoUrl) && (
                <Button type="button" variant="outline" size="sm" onClick={onLogoPreview}>
                  <Maximize2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div
              role="button"
              tabIndex={0}
              className="p-4 bg-muted rounded-xl min-h-[180px] border border-border flex items-center justify-center cursor-pointer"
              onClick={openPreview}
              onKeyDown={(e) => {
                if (e.key === "Enter") openPreview();
              }}
            >
              {pendingLogoFile ? (
                <img
                  src={previaLogo ?? undefined}
                  alt="Logo (prévia)"
                  className="max-h-[240px] w-full object-contain"
                />
              ) : companyData.logoUrl ? (
                <img src={companyData.logoUrl} alt="Logo" className="max-h-[240px] w-full object-contain" />
              ) : (
                <span className="text-sm text-muted-foreground">Nenhuma logo enviada</span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
