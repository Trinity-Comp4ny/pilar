import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/safeError";
import { ROLE_LABEL, reasonFor, type Feature } from "@/lib/permissions";

const KNOWN_FEATURES: Feature[] = [
  "dashboard",
  "relatorios",
  "leads",
  "propostas",
  "clientes",
  "projetos",
  "mapa",
  "financeiro",
  "pessoas",
  "metas",
  "portal_cliente",
  "ai_chat",
  "timesheet",
  "obras",
  "obras_fornecedores",
  "obras_clima",
  "obras_diario",
  "obras_cronograma",
  "obras_cotacoes",
  "obras_estoque",
  "obras_conta",
  "estimativa_obra",
  "obras_projeto",
  "projeto_arquivos",
  "admin_portal",
  "billing",
  "financeiro_folha",
];

const FEATURE_LABEL: Record<Feature, string> = {
  dashboard: "Dashboard",
  relatorios: "Relatórios",
  leads: "Leads",
  propostas: "Propostas",
  clientes: "Clientes",
  projetos: "Projetos",
  mapa: "Mapa",
  financeiro: "Financeiro",
  pessoas: "Equipe",
  metas: "Metas",
  portal_cliente: "Portal do Cliente",
  ai_chat: "Agentes",
  meu_trabalho: "Tarefas",
  obras: "Obras",
  obras_fornecedores: "Fornecedores",
  obras_clima: "Clima",
  obras_diario: "Diário de obra",
  obras_cronograma: "Cronograma da obra",
  obras_cotacoes: "Cotações",
  obras_estoque: "Estoque",
  obras_conta: "Conta da obra",
  estimativa_obra: "Estimativa de obra",
  obras_projeto: "Projeto da obra",
  projeto_arquivos: "Arquivos do projeto",
  timesheet: "Timesheet",
  admin_portal: "Admin Portal",
  billing: "Assinatura",
  financeiro_folha: "Folha de pagamento",
};

function isKnownFeature(value: string | null): value is Feature {
  return !!value && (KNOWN_FEATURES as string[]).includes(value);
}

export default function SemAcesso() {
  const [params] = useSearchParams();
  const { profile } = useAuth();
  const { role, isAdmin, isImpersonating } = usePermissions();
  const [pedindo, setPedindo] = useState(false);
  const [pedido, setPedido] = useState(false);

  const recursoParam = params.get("recurso");
  const recurso = isKnownFeature(recursoParam) ? recursoParam : null;
  const recursoLabel = recurso ? FEATURE_LABEL[recurso] : "esta página";
  const motivo = recurso ? reasonFor(recurso, "view") : "Seu perfil não tem acesso";
  const roleLabel = role ? (ROLE_LABEL[role] ?? role) : "sem perfil";

  const podePedir = !!recurso && !!profile?.empresas && !isAdmin && !isImpersonating;

  const pedir = async () => {
    if (!recurso) return;
    setPedindo(true);
    try {
      const { data, error } = await supabase.rpc("pedir_acesso", { p_recurso: recurso });
      if (error) throw error;
      if (data) setPedido(true);
      else toast.info("Nenhum administrador recebe avisos pela Pilar", { description: "Fale direto com ele." });
    } catch (e) {
      toast.error("O pedido não foi enviado", { description: getSafeErrorMessage(e, "Tente de novo.") });
    } finally {
      setPedindo(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-background px-6">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="mx-auto w-14 h-14 rounded-full bg-brand/10 flex items-center justify-center">
          <ShieldOff className="w-7 h-7 text-ink" strokeWidth={1.5} />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-medium tracking-tight">Você ainda não tem acesso</h1>
          <p className="text-sm text-muted-foreground">
            Sua conta existe, mas o administrador ainda não liberou{" "}
            <span className="font-medium text-foreground">{recursoLabel}</span> para você.
          </p>
        </div>

        <div className="rounded-lg border border-black/5 bg-muted/30 p-4 text-left text-sm space-y-1">
          <div className="flex justify-between gap-6">
            <span className="text-muted-foreground">Seu perfil</span>
            <span className="font-medium">{roleLabel}</span>
          </div>
          <div className="flex justify-between gap-6">
            <span className="text-muted-foreground">Necessário</span>
            <span className="text-right font-medium">{motivo.replace("Requer permissão: ", "")}</span>
          </div>
          {profile?.empresas?.nome && (
            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">Empresa</span>
              <span className="font-medium">{profile.empresas.nome}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {pedido ? (
            <p role="status" className="flex items-center justify-center gap-2 text-sm text-ink">
              <CheckCircle2 className="h-4 w-4 text-positive-strong" aria-hidden="true" />
              Pedido enviado ao administrador
            </p>
          ) : (
            podePedir && (
              <Button variant="brand" onClick={pedir} loading={pedindo}>
                Pedir acesso ao administrador
              </Button>
            )
          )}
          <Button asChild variant={podePedir ? "ghost" : "brand"}>
            <Link to="/inicio">Voltar ao início</Link>
          </Button>
          {!podePedir && (
            <p className="text-xs text-muted-foreground">Precisa desse acesso? Fale com um admin da sua empresa.</p>
          )}
        </div>
      </div>
    </div>
  );
}
