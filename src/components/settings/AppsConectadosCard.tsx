import { Esqueleto } from "@/components/motion/Esqueleto";
import { useState } from "react";
import { Bot } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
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

const DOMINIOS = [
  { dominio: "projetos", nome: "Projetos", como: "Confirma na conversa" },
  { dominio: "tarefas", nome: "Tarefas", como: "Confirma na conversa" },
  { dominio: "financeiro", nome: "Financeiro", como: "Aprova na Pilar" },
] as const;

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
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 shrink-0 text-ink-soft" />
          <h3 className="font-semibold text-ink">Apps de IA</h3>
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
                <ul className="divide-y divide-border rounded-lg border border-border-subtle">
                  {DOMINIOS.map(({ dominio, nome, como }) => (
                    <li key={dominio} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{nome}</p>
                        <p className="text-xs text-muted-foreground">
                          {app[dominio] === null ? "Indisponível" : app[dominio] ? como : "Só consulta"}
                        </p>
                      </div>
                      <Switch
                        aria-label={`${nome}: permitir mudanças`}
                        checked={app[dominio] === true}
                        disabled={
                          app[dominio] === null ||
                          (!app[dominio] &&
                            (!can(dominio === "tarefas" ? "projetos" : dominio, "edit") ||
                              isImpersonating ||
                              ((dominio === "projetos" || dominio === "tarefas") && !isAdmin) ||
                              (dominio === "tarefas" && app.projetos !== true)))
                        }
                        onCheckedChange={(ligar) => setDecisao({ app, dominio, acao: ligar ? "habilitar" : "revogar" })}
                      />
                    </li>
                  ))}
                </ul>
                <PedidosDoApp clientId={app.id} />
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Sempre na Pilar: dinheiro, envio ao cliente, exclusão e mais de 5 mudanças.
        </p>
      </CardContent>
      <ConfirmDialog
        open={!!decisao}
        onOpenChange={(open) => {
          if (!open && !salvando) setDecisao(null);
        }}
        title={
          decisao?.acao === "desconectar"
            ? "Desconectar aplicativo?"
            : `${decisao?.acao === "habilitar" ? "Permitir" : "Desligar"} ${
                DOMINIOS.find((d) => d.dominio === decisao?.dominio)?.nome.toLowerCase() ?? "mudanças"
              }?`
        }
        description={
          decisao?.acao === "habilitar"
            ? decisao.dominio === "financeiro"
              ? "O app prepara lançamentos. Você aprova cada um na Pilar."
              : "O app muda status depois do seu sim na conversa. Dá para desfazer aqui."
            : decisao?.acao === "revogar"
              ? "O app volta a só consultar."
              : "O app perde o acesso à sua conta."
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
