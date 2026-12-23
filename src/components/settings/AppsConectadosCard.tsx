import { Esqueleto } from "@/components/motion/Esqueleto";
import { useState } from "react";
import { Bot, ShieldCheck } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PedidosDoApp } from "./PedidosDoApp";
import { ConfirmDialog } from "@/components/ConfirmDialog";

type AppConectado = {
  id: string;
  nome: string;
  financeiro: boolean | null;
  projetos: boolean | null;
  tarefas: boolean | null;
};
type Decisao = {
  app: AppConectado;
  acao: "habilitar" | "revogar" | "desconectar";
  dominio?: "financeiro" | "projetos" | "tarefas";
};

export function AppsConectadosCard() {
  const { user, profile } = useAuth();
  const { can, isImpersonating, isAdmin } = usePermissions();
  const [decisao, setDecisao] = useState<Decisao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const apps = useQuery({
    queryKey: ["mcp-apps-conectados", user?.id, profile?.empresa_id],
    enabled: !!user?.id && !!profile?.empresa_id,
    queryFn: async (): Promise<AppConectado[]> => {
      const { data, error } = await supabase.auth.oauth.listGrants();
      if (error || !Array.isArray(data)) throw new Error("Não foi possível listar os apps");
      return Promise.all(
        data.map(async ({ client }) => {
          const [res, projeto, tarefa] = await Promise.all([
            supabase.rpc("mcp_financeiro_permissao", { p_client_id: client.id }),
            supabase.rpc("mcp_projetos_permissao", { p_client_id: client.id }),
            supabase.rpc("mcp_tarefas_permissao", { p_client_id: client.id }),
          ]);
          return {
            id: client.id,
            nome: client.name?.trim() || "Aplicativo externo",
            financeiro: res.error ? null : res.data === true,
            projetos: projeto.error ? null : projeto.data === true,
            tarefas: tarefa.error ? null : tarefa.data === true,
          };
        })
      );
    },
    staleTime: 0,
  });

  const confirmar = async () => {
    if (!decisao) return;
    setSalvando(true);
    try {
      if (decisao.acao === "desconectar") {
        // O OAuth é a autoridade final: remover o consentimento continua
        // possível mesmo se a RPC granular estiver indisponível.
        await supabase.rpc("mcp_financeiro_definir_permissao", { p_client_id: decisao.app.id, p_permitir: false }).then(
          () => undefined,
          () => undefined
        );
        await supabase.rpc("mcp_tarefas_definir_permissao", { p_client_id: decisao.app.id, p_permitir: false }).then(
          () => undefined,
          () => undefined
        );
        await supabase.rpc("mcp_projetos_definir_permissao", { p_client_id: decisao.app.id, p_permitir: false }).then(
          () => undefined,
          () => undefined
        );
        const { error } = await supabase.auth.oauth.revokeGrant({ clientId: decisao.app.id });
        if (error) throw error;
      } else {
        const rpc =
          decisao.dominio === "projetos"
            ? "mcp_projetos_definir_permissao"
            : decisao.dominio === "tarefas"
              ? "mcp_tarefas_definir_permissao"
              : "mcp_financeiro_definir_permissao";
        const { error, data } = await supabase.rpc(rpc, {
          p_client_id: decisao.app.id,
          p_permitir: decisao.acao === "habilitar",
        });
        if (error || data !== (decisao.acao === "habilitar")) throw error ?? new Error("Permissão não alterada");
      }
      setDecisao(null);
      toast.success("Conexão atualizada");
      await apps.refetch();
    } catch {
      toast.error("Não foi possível atualizar a conexão", { description: "Confira as permissões e tente novamente." });
      await apps.refetch();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex items-start gap-3">
          <Bot className="mt-0.5 h-5 w-5 shrink-0 text-ink-soft" />
          <div>
            <h3 className="font-semibold text-ink">Aplicativos de IA conectados</h3>
            <p className="text-sm text-muted-foreground">
              Gerencie o acesso de aplicativos externos à sua conta da Pilar.
            </p>
          </div>
        </div>
        {apps.isLoading ? (
          <Esqueleto forma="texto" linhas={2} label="Carregando as conexões" />
        ) : apps.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Não foi possível consultar as conexões.</p>
            <Button variant="outline" size="sm" onClick={() => void apps.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : !apps.data?.length ? (
          <p className="text-sm text-muted-foreground">Nenhum aplicativo externo conectado.</p>
        ) : (
          <div className="divide-y divide-border">
            {apps.data.map((app) => (
              <div key={app.id} className="space-y-3 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-medium text-ink">{app.nome}</p>
                  <Button variant="outline" size="sm" onClick={() => setDecisao({ app, acao: "desconectar" })}>
                    Desconectar
                  </Button>
                </div>
                {(["projetos", "tarefas", "financeiro"] as const).map((dominio) => (
                  <div key={dominio} className="rounded-lg border border-border-subtle bg-surface-muted p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">
                          {dominio === "projetos"
                            ? "Preparar alterações de projetos"
                            : dominio === "tarefas"
                              ? "Preparar alterações de tarefas"
                              : "Preparar solicitações financeiras"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {app[dominio] === null
                            ? "Permissão indisponível"
                            : app[dominio]
                              ? "Autorizado"
                              : "Somente consulta"}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={
                          app[dominio] === null ||
                          (!app[dominio] &&
                            (!can(dominio === "tarefas" ? "projetos" : dominio, "edit") ||
                              isImpersonating ||
                              ((dominio === "projetos" || dominio === "tarefas") && !isAdmin) ||
                              (dominio === "tarefas" && app.projetos !== true)))
                        }
                        onClick={() => setDecisao({ app, dominio, acao: app[dominio] ? "revogar" : "habilitar" })}
                      >
                        {dominio === "projetos"
                          ? app[dominio]
                            ? "Revogar projetos"
                            : "Autorizar projetos"
                          : dominio === "tarefas"
                            ? app[dominio]
                              ? "Revogar tarefas"
                              : "Autorizar tarefas"
                            : app[dominio]
                              ? "Revogar"
                              : "Autorizar"}
                      </Button>
                    </div>
                  </div>
                ))}
                <PedidosDoApp clientId={app.id} />
              </div>
            ))}
          </div>
        )}
        <div className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Preparar não é executar. Quando a escrita estiver disponível no conector, cada solicitação precisará da sua
            aprovação na caixa de pendências.
          </span>
        </div>
      </CardContent>
      <ConfirmDialog
        open={!!decisao}
        onOpenChange={(open) => {
          if (!open && !salvando) setDecisao(null);
        }}
        title={
          decisao?.acao === "habilitar"
            ? decisao.dominio === "projetos"
              ? "Autorizar alterações de projetos?"
              : decisao.dominio === "tarefas"
                ? "Autorizar alterações de tarefas?"
                : "Autorizar preparação financeira?"
            : decisao?.acao === "revogar"
              ? decisao.dominio === "projetos"
                ? "Revogar alterações de projetos?"
                : decisao.dominio === "tarefas"
                  ? "Revogar alterações de tarefas?"
                  : "Revogar preparação financeira?"
              : "Desconectar aplicativo?"
        }
        description={
          decisao?.acao === "habilitar"
            ? decisao.dominio === "projetos"
              ? "O aplicativo poderá propor mudanças de status de projetos ativos. Você aprova cada mudança na Pilar."
              : decisao.dominio === "tarefas"
                ? "O aplicativo poderá propor mudanças de status de tarefas vinculadas a projetos ativos. Exige permissão de projetos e sua aprovação para cada solicitação."
                : "O aplicativo poderá propor receitas e despesas, mas não poderá aprovar, pagar ou dar baixa."
            : decisao?.acao === "revogar"
              ? "O aplicativo não poderá preparar novos pedidos. Os pedidos antigos não serão reativados por uma nova autorização."
              : "O aplicativo perderá o acesso OAuth e as autorizações de preparação."
        }
        itemName={decisao?.app.nome}
        confirmText={
          decisao?.acao === "habilitar" ? "Autorizar" : decisao?.acao === "revogar" ? "Revogar" : "Desconectar"
        }
        variant={decisao?.acao === "habilitar" ? "default" : "destructive"}
        loading={salvando}
        keepOpen
        onConfirm={() => void confirmar()}
      />
    </Card>
  );
}
