import { useState } from "react";
import { FolderSync } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PontoStatus } from "@/components/StatusBadge";
import type { StatusTone } from "@/lib/status";
import { BusyMark } from "@/components/motion/BusyMark";
import { formatDateTime } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";

type Fonte = "drive" | "autodesk";
type Vinculo = { id: string; nome: string; fonte: Fonte };
type Estado = { ativo: boolean; baseline_pronto?: boolean; ultima_ok?: string | null; ultimo_estado?: string | null };
function interpretarEstado(v: unknown): Estado {
  if (!v || typeof v !== "object" || Array.isArray(v) || !("ativo" in v)) throw new Error("Status indisponível");
  const obj = v as Record<string, unknown>;
  return {
    ativo: obj.ativo === true,
    baseline_pronto: obj.baseline_pronto === true,
    ultima_ok: typeof obj.ultima_ok === "string" ? obj.ultima_ok : null,
    ultimo_estado: typeof obj.ultimo_estado === "string" ? obj.ultimo_estado : null,
  };
}

export function MonitoramentoArquivosCard({ projetoId, canEdit }: { projetoId: string; canEdit: boolean }) {
  const { user, profile } = useAuth();
  const { isAdmin, isImpersonating } = usePermissions();
  const podeConfigurar = canEdit && isAdmin && !isImpersonating;
  const key = ["projeto-monitoramento", projetoId, profile?.empresa_id, user?.id] as const;
  const query = useQuery({
    queryKey: key,
    enabled: !!user?.id && !!profile?.empresa_id,
    queryFn: async (): Promise<Vinculo[]> => {
      const [drive, autodesk] = await Promise.all([
        supabase
          .from("drive_pastas")
          .select("id,nome")
          .eq("projeto_id", projetoId)
          .eq("empresa_id", profile!.empresa_id!)
          .order("nome")
          .limit(30),
        supabase
          .from("autodesk_recursos")
          .select("id,nome")
          .eq("projeto_id", projetoId)
          .eq("tipo", "folders")
          .eq("vinculado_ao_projeto", true)
          .order("nome")
          .limit(30),
      ]);
      if (drive.error) throw drive.error;
      if (autodesk.error) throw autodesk.error;
      return [
        ...(drive.data ?? []).map((p) => ({ ...p, fonte: "drive" as const })),
        ...(autodesk.data ?? []).map((p) => ({ ...p, fonte: "autodesk" as const })),
      ];
    },
    staleTime: 30_000,
  });
  if (!query.isLoading && !query.isError && !query.data?.length) return null;
  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start gap-3">
          <FolderSync className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
          <div>
            <h3 className="text-sm font-semibold text-ink">Monitoramento de arquivos</h3>
            <p className="text-sm text-muted-foreground">
              Acompanhe alterações nas pastas vinculadas e receba avisos na central de operações. Nenhum arquivo ou
              disciplina será alterado.
            </p>
          </div>
        </div>
        {query.isLoading ? (
          <BusyMark />
        ) : query.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Não foi possível carregar os vínculos.</p>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {query.data?.map((vinculo) => (
              <MonitoramentoLinha key={vinculo.id} vinculo={vinculo} podeConfigurar={podeConfigurar} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MonitoramentoLinha({ vinculo, podeConfigurar }: { vinculo: Vinculo; podeConfigurar: boolean }) {
  const { user, profile } = useAuth();
  const cache = useQueryClient();
  const key = ["projeto-monitoramento-status", vinculo.id, vinculo.fonte, user?.id, profile?.empresa_id] as const;
  const [decisao, setDecisao] = useState<boolean | null>(null);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("projeto_monitoramento_status", {
        p_fonte: vinculo.fonte,
        p_vinculo: vinculo.id,
      });
      if (error) throw error;
      return interpretarEstado(data);
    },
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
  const acao = useMutation({
    mutationFn: async (permitir: boolean) => {
      const { data, error } = await supabase.rpc("projeto_monitoramento_configurar", {
        p_fonte: vinculo.fonte,
        p_vinculo: vinculo.id,
        p_permitir: permitir,
      });
      if (error) throw error;
      if (data !== permitir) throw new Error("Não foi possível atualizar a autorização");
    },
    onSuccess: async (_, permitir) => {
      await cache.invalidateQueries({ queryKey: key });
      toast.success(permitir ? "Monitoramento autorizado" : "Monitoramento desativado");
      setDecisao(null);
    },
    onError: (error) =>
      toast.error("Não foi possível atualizar o monitoramento", {
        description: getSafeErrorMessage(error, "Confira sua conexão e permissões."),
      }),
  });
  const estado = query.data;
  const falhou = !!estado?.ativo && !!estado.ultimo_estado && estado.ultimo_estado !== "ok";
  const [tom, status]: [StatusTone, string] = !estado?.ativo
    ? ["neutral", "Não autorizado"]
    : falhou
      ? ["danger", "Última leitura falhou"]
      : !estado.baseline_pronto
        ? ["info", "Aguardando primeira leitura"]
        : ["done", "Acompanhando alterações"];
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium text-ink">{vinculo.nome}</p>
        <p className="text-xs text-muted-foreground">{vinculo.fonte === "drive" ? "Google Drive" : "Autodesk"}</p>
        {falhou && (
          <p className="mt-1 text-xs text-danger-strong">
            Pode faltar versão nesta lista. A Pilar tenta de novo sozinha; se continuar, reconecte em Configurações,
            Integrações.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        {query.isLoading ? (
          <BusyMark />
        ) : query.isError ? (
          <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
            Recarregar status
          </Button>
        ) : (
          <>
            <div className="space-y-0.5">
              <PontoStatus tom={tom}>{status}</PontoStatus>
              {estado?.ultima_ok && (
                <p className="text-xs text-muted-foreground">Última leitura: {formatDateTime(estado.ultima_ok)}</p>
              )}
            </div>
            {podeConfigurar && (
              <Button
                variant={estado?.ativo ? "outline" : "brand"}
                size="sm"
                onClick={() => setDecisao(!estado?.ativo)}
              >
                {estado?.ativo ? "Desativar" : "Autorizar"}
              </Button>
            )}
          </>
        )}
      </div>
      <ConfirmDialog
        open={decisao !== null}
        onOpenChange={(open) => {
          if (!open && !acao.isPending) setDecisao(null);
        }}
        title={decisao ? "Autorizar monitoramento?" : "Desativar monitoramento?"}
        itemName={vinculo.nome}
        description={
          decisao
            ? "A Pilar consultará apenas os metadados dos arquivos diretamente nesta pasta, conforme a conexão existente, para identificar alterações. Não baixará conteúdo nem mudará o status do projeto."
            : "A Pilar deixará de monitorar esta pasta. Os arquivos e o vínculo serão mantidos."
        }
        confirmText={decisao ? "Autorizar" : "Desativar"}
        loading={acao.isPending}
        keepOpen
        onConfirm={() => {
          if (decisao !== null) acao.mutate(decisao);
        }}
      />
    </div>
  );
}
