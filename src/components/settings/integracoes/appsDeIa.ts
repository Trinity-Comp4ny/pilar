import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export const CADASTROS = [
  "clientes",
  "propostas",
  "disciplinas",
  "obras",
  "documentos",
  "pessoas",
  "novos_projetos",
  "apoio_financeiro",
] as const;
export type Cadastro = (typeof CADASTROS)[number];
export type Dominio = "financeiro" | "projetos" | "tarefas" | "leads" | Cadastro;
export type Area = Exclude<Cadastro, "novos_projetos"> | "financeiro" | "projetos" | "tarefas" | "leads";
export type Conexao = {
  id: string;
  nome: string;
  financeiro: boolean | null;
  projetos: boolean | null;
  tarefas: boolean | null;
  leads: boolean | null;
  cadastros: Record<Cadastro, boolean | null>;
  /** Áreas "Sem acesso". Vale para o app inteiro; null = não deu para ler. */
  bloqueios: string[] | null;
};
/** O mesmo app registra um cliente novo a cada reconexão: para a pessoa é um só. */
export type AppDeIa = { nome: string; atual: Conexao; antigas: Conexao[] };

export async function revogarConexao(clientId: string) {
  // O OAuth é a autoridade final: remover o consentimento continua possível
  // mesmo se a RPC granular estiver indisponível.
  for (const rpc of [
    "mcp_financeiro_definir_permissao",
    "mcp_tarefas_definir_permissao",
    "mcp_leads_definir_permissao",
    "mcp_projetos_definir_permissao",
  ] as const) {
    await supabase.rpc(rpc, { p_client_id: clientId, p_permitir: false }).then(
      () => undefined,
      () => undefined
    );
  }
  for (const dominio of CADASTROS) {
    await supabase
      .rpc("mcp_acao_definir_permissao", { p_client_id: clientId, p_dominio: dominio, p_permitir: false })
      .then(
        () => undefined,
        () => undefined
      );
  }
  const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
  if (error) throw error;
}

export function useAppsDeIa() {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["mcp-apps-conectados", user?.id, profile?.empresa_id],
    enabled: !!user?.id && !!profile?.empresa_id,
    staleTime: 0,
    queryFn: async (): Promise<AppDeIa[]> => {
      const { data, error } = await supabase.auth.oauth.listGrants();
      if (error || !Array.isArray(data)) throw new Error("Não foi possível listar os apps");
      const recentes = [...data].sort((a, b) => (b.granted_at ?? "").localeCompare(a.granted_at ?? ""));
      const conexoes = await Promise.all(
        recentes.map(async ({ client }): Promise<Conexao> => {
          const [res, projeto, tarefa, lead, bloqueio] = await Promise.all([
            supabase.rpc("mcp_financeiro_permissao", { p_client_id: client.id }),
            supabase.rpc("mcp_projetos_permissao", { p_client_id: client.id }),
            supabase.rpc("mcp_tarefas_permissao", { p_client_id: client.id }),
            supabase.rpc("mcp_leads_permissao", { p_client_id: client.id }),
            supabase.rpc("mcp_consulta_bloqueios", { p_client_id: client.id }),
          ]);
          const ligados = await Promise.all(
            CADASTROS.map(async (dominio) => {
              const r = await supabase.rpc("mcp_acao_permissao", { p_client_id: client.id, p_dominio: dominio });
              return [dominio, r.error ? null : r.data === true] as const;
            })
          );
          return {
            id: client.id,
            nome: client.name?.trim() || "Aplicativo externo",
            financeiro: res.error ? null : res.data === true,
            projetos: projeto.error ? null : projeto.data === true,
            tarefas: tarefa.error ? null : tarefa.data === true,
            leads: lead.error ? null : lead.data === true,
            cadastros: Object.fromEntries(ligados) as Conexao["cadastros"],
            bloqueios: bloqueio.error || !Array.isArray(bloqueio.data) ? null : bloqueio.data,
          };
        })
      );
      const porNome = new Map<string, AppDeIa>();
      for (const c of conexoes) {
        const app = porNome.get(c.nome);
        if (app) app.antigas.push(c);
        else porNome.set(c.nome, { nome: c.nome, atual: c, antigas: [] });
      }
      return [...porNome.values()];
    },
  });
}
