import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Json } from "@/integrations/supabase/types";
import { onlyDigits } from "@/lib/maskUtils";
import { errorMessage } from "@/lib/errors";
import { getSafeErrorMessage } from "@/lib/safeError";
import { softDelete, restaurar } from "@/lib/softDelete";
import { analytics } from "@/lib/analytics";
import { otimista, semOItem } from "@/lib/otimista";

/**
 * Mensagem escrita pela própria edge function (`safeErrorResponse`) para o usuário:
 * diz o que fazer ("Cadastre o e-mail da empresa em Configurações..."). Não passa
 * pelo filtro de getSafeErrorMessage, que só conhece erros de banco e trocaria
 * tudo por "Tente novamente." (12/11: convite do portal falhava sem dizer o motivo).
 */
class ErroDaFunction extends Error {}

type ErroInvoke = { message?: string; context?: { json?: () => Promise<{ error?: string } | null> } };

async function erroDoInvoke(fnError: ErroInvoke): Promise<Error> {
  const body = fnError.context ? await fnError.context.json?.().catch(() => null) : null;
  const msg = body?.error?.trim();
  if (msg) return new ErroDaFunction(msg);
  return new Error(fnError.message || "Erro desconhecido");
}

function descricaoDoErro(error: Error): string {
  if (error instanceof ErroDaFunction) return error.message;
  return getSafeErrorMessage(error, "Tente novamente.");
}

export interface ContaBancaria {
  banco: string;
  agencia: string;
  conta: string;
  tipo: string;
  is_primary?: boolean;
  [key: string]: Json | undefined;
}

export interface ChavePix {
  chave: string;
  tipo: string;
}

export type TipoPessoa = "PF" | "PJ";
export type PortalStatus = "sem_acesso" | "convite_pendente" | "ativo";

/** Pessoa de contato de um cliente (ex.: o diretor de obras da construtora). */
export interface ContatoCliente {
  id: string;
  nome: string;
  cargo?: string;
  email?: string;
  telefone?: string;
}

export interface Cliente {
  id: string;
  /** Empresa dona do cliente (select("*") já traz); o ultra_admin usa para agir em outra empresa. */
  empresa_id?: string;
  nome: string;
  sobrenome?: string;
  tipo_pessoa?: TipoPessoa | null;
  cpf_cnpj: string;
  endereco: string;
  contato: string;
  email: string;
  tipo_nf?: string;
  origem?: string;
  contas_bancarias?: ContaBancaria[];
  chaves_pix?: ChavePix[];
  contatos?: ContatoCliente[];
}

export interface ClienteFormData {
  nome: string;
  sobrenome: string;
  tipo_pessoa: TipoPessoa;
  cpf_cnpj: string;
  endereco: string;
  contato: string;
  email: string;
  origem: string;
  contas_bancarias: ContaBancaria[];
  chaves_pix: ChavePix[];
}

// ---------------------------------------------------------------------------
// Hook paginado — paginação REAL no servidor via RPC listar_clientes_paginado.
// Filtros (busca, origem, tipo PF/PJ, com/sem portal, com/sem projeto),
// ordenação e limit/offset rodam no Postgres, escopados por empresa (RLS).
// O hook original useClientes() continua disponível para mutations e para
// consumidores que ainda precisam da lista completa.
// ---------------------------------------------------------------------------

export type ClienteSortField = "nome" | "cpf_cnpj" | "created_at";

// "all" -> todos; "com"/"sem" -> filtro booleano no servidor.
export type FiltroTriplo = "all" | "com" | "sem";

export interface UseClientesPaginadosOptions {
  page?: number; // 0-based
  pageSize?: number;
  search?: string;
  origem?: string; // "all" ou o valor da origem
  tipoPessoa?: string; // "all" | "PF" | "PJ"
  portal?: FiltroTriplo;
  projeto?: FiltroTriplo;
  sortField?: ClienteSortField;
  sortDir?: "asc" | "desc";
  enabled?: boolean;
}

const triploToBool = (v: FiltroTriplo | undefined): boolean | null => (v === "com" ? true : v === "sem" ? false : null);

type ParamsClientesPagina = Required<Omit<UseClientesPaginadosOptions, "enabled">>;

/** Chave da lista paginada; o prefetch de entrada usa a mesma. */
export const chaveClientesLista = (p: ParamsClientesPagina) => ["clientes", "lista", p] as const;

export async function fetchClientesPagina(p: ParamsClientesPagina) {
  const { page, pageSize, search, origem, tipoPessoa, portal, projeto, sortField, sortDir } = p;
  // RPC ainda não está em types.ts (rodar gen:types após deploy da migration).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("listar_clientes_paginado", {
    p_search: search.trim() || null,
    p_origem: origem === "all" ? null : origem,
    p_tipo_pessoa: tipoPessoa === "all" ? null : tipoPessoa,
    p_tem_portal: triploToBool(portal),
    p_com_projeto: triploToBool(projeto),
    p_sort_field: sortField,
    p_sort_dir: sortDir,
    p_limit: pageSize,
    p_offset: page * pageSize,
  });
  if (error) throw error;
  const rows = (data ?? []) as (Cliente & { total_count: number })[];
  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  const clientes = rows.map(({ total_count: _tc, ...c }) => c as Cliente);
  return { clientes, total };
}

export function useClientesPaginados(options: UseClientesPaginadosOptions = {}) {
  const {
    page = 0,
    pageSize = 20,
    search = "",
    origem = "all",
    tipoPessoa = "all",
    portal = "all",
    projeto = "all",
    sortField = "nome",
    sortDir = "asc",
    enabled = true,
  } = options;

  const query = useQuery({
    // Prefixo ["clientes"] para que as invalidações das mutations (upsert/delete/
    // restore, que invalidam ["clientes"]) também atualizem esta lista.
    queryKey: chaveClientesLista({ page, pageSize, search, origem, tipoPessoa, portal, projeto, sortField, sortDir }),
    queryFn: () =>
      fetchClientesPagina({ page, pageSize, search, origem, tipoPessoa, portal, projeto, sortField, sortDir }),
    enabled,
    // Mantém a página anterior visível durante a troca de página/filtro,
    // evitando o flash de skeleton a cada navegação.
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 3,
  });

  return {
    clientes: query.data?.clientes ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error as Error | null,
    refetch: query.refetch,
  };
}

// Origens distintas (para o filtro), via RPC — sem baixar a lista inteira.
export function useOrigensClientes(enabled = true) {
  return useQuery({
    queryKey: ["clientes", "origens"],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("listar_origens_clientes");
      if (error) throw error;
      return ((data ?? []) as { origem: string }[]).map((r) => r.origem);
    },
    enabled,
    staleTime: 1000 * 60 * 3,
  });
}

// ---------------------------------------------------------------------------

export interface UseClientesOptions {
  // Quando false, não dispara as consultas que baixam a lista completa e os
  // conjuntos auxiliares (portal/projeto). A lista de Clientes usa a paginação
  // server-side e só precisa das mutations deste hook.
  enableListQueries?: boolean;
  // Status do portal por cliente. Segue enableListQueries por padrão; a lista
  // paginada desliga as listas completas mas ainda mostra o selo do portal.
  enablePortalStatus?: boolean;
}

export const useClientes = (options: UseClientesOptions = {}) => {
  const { enableListQueries = true, enablePortalStatus = enableListQueries } = options;
  const queryClient = useQueryClient();

  const clientesQuery = useQuery({
    queryKey: ["clientes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clientes").select("*").is("deleted_at", null).order("nome");

      if (error) throw error;
      // Tipos gerados marcam campos opcionais como `string | null`, mas a interface
      // Cliente usa `string | undefined`. Cast via unknown evita atualizar todos
      // os consumidores neste momento.
      return (data ?? []) as unknown as Cliente[];
    },
    enabled: enableListQueries,
    staleTime: 1000 * 60 * 3,
  });

  const upsertMutation = useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: ClienteFormData }) => {
      const nullIfEmpty = (v: string) => v?.trim() || null;
      // Persistir só dígitos: a máscara é aplicada só na exibição. Assim a
      // unicidade por empresa e a deduplicação não dependem da formatação.
      const cpfCnpjDigits = onlyDigits(data.cpf_cnpj);
      const payload = {
        nome: data.nome.trim(),
        sobrenome: data.sobrenome?.trim() || null,
        // tipo_pessoa é coluna nova, ainda fora dos tipos gerados: ver cast abaixo.
        tipo_pessoa: data.tipo_pessoa || null,
        cpf_cnpj: cpfCnpjDigits || null,
        endereco: nullIfEmpty(data.endereco),
        contato: nullIfEmpty(data.contato),
        email: nullIfEmpty(data.email),
        origem: nullIfEmpty(data.origem),
        contas_bancarias: data.contas_bancarias as unknown as Json,
        chaves_pix: data.chaves_pix as unknown as Json,
      };

      // tipo_pessoa ainda não está em types.ts (rodar gen:types após deploy da
      // migration). Cast para evitar o erro de tipo até lá.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const clientesTable = supabase.from("clientes") as any;

      if (id) {
        const { error } = await clientesTable.update(payload).eq("id", id);
        if (error) throw error;
        return id;
      } else {
        const { data: empresaId, error: empresaError } = await supabase.rpc("get_user_empresa_id");
        if (empresaError) throw empresaError;
        // Texto casa com KNOWN_USER_ERRORS (safeError), então o toast mostra a causa.
        if (!empresaId) throw new Error("Usuário não associado a uma empresa");
        const { data: criado, error } = await clientesTable
          .insert({ ...payload, empresa_id: empresaId })
          .select("id")
          .single();
        if (error) throw error;
        return criado?.id as string | undefined;
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["clientes"] });
      // Página de detalhe usa ["cliente", id]: invalida para refletir a edição.
      queryClient.invalidateQueries({ queryKey: ["cliente"] });
      if (!variables.id) analytics.track("cliente_criado", { tipo_pessoa: variables.data.tipo_pessoa ?? null });
      toast.success(variables.id ? "Cliente atualizado" : "Cliente cadastrado", {
        description: variables.id
          ? "Dados do cliente atualizados com sucesso"
          : "Novo cliente foi adicionado com sucesso",
      });
    },
    onError: (error: unknown) => {
      const err = error as { code?: string; message?: string };
      if (err.code === "23505") {
        // Só cpf_cnpj é único por empresa; email/telefone podem repetir (ACH-CLI-03).
        if (err.message?.includes("cpf_cnpj")) {
          toast.error("CPF/CNPJ já cadastrado", { description: "Este documento já pertence a outro cliente." });
        } else {
          toast.error("Registro duplicado", { description: "Um dos campos já está em uso por outro cliente." });
        }
      } else {
        toast.error("Erro ao salvar", { description: getSafeErrorMessage(err, "Confira os dados e tente de novo.") });
      }
    },
  });

  // Restaura um cliente soft-deletado (usado pelo "Desfazer" do toast).
  const restoreMutation = useMutation({
    mutationFn: async (id: string) => {
      const error = await restaurar("clientes", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clientes"] });
      toast.success("Cliente restaurado");
    },
    onError: (error: unknown) => {
      toast.error("Erro ao restaurar", { description: errorMessage(error) });
    },
  });

  const tirar = otimista<string>(queryClient, ["clientes"], semOItem);
  const deleteMutation = useMutation({
    // Soft delete: preserva receitas/propostas/leads históricos (FK ON DELETE
    // SET NULL orfanaria esses registros num hard delete).
    mutationFn: async (id: string) => {
      // Via RPC: a policy de SELECT esconde deletado, então UPDATE direto leva 42501.
      const error = await softDelete("clientes", id);
      if (error) throw error;
    },
    onMutate: tirar.onMutate,
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ["clientes"] });
      toast.success("Cliente excluído", {
        action: {
          label: "Desfazer",
          onClick: () => restoreMutation.mutate(id),
        },
      });
    },
    onError: (error: unknown, id, contexto) => {
      tirar.onError(error, id, contexto);
      toast.error("Erro ao excluir", { description: errorMessage(error) });
    },
  });

  // Status do portal por cliente (spec 099): distingue convite ainda não aceito
  // (senha_hash nulo) de acesso já ativo, para a listagem mostrar os 3 estados.
  const portalStatusQuery = useQuery({
    queryKey: ["portal-status-por-cliente"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cliente_portal_accounts")
        .select("cliente_id, senha_hash")
        .eq("ativo", true);
      if (error) throw error;
      const map = new Map<string, PortalStatus>();
      // Vários acessos por cliente (SPEC 164): basta um ativo para o cliente estar "ativo".
      for (const row of data ?? []) {
        const id = row.cliente_id as string;
        if (map.get(id) === "ativo") continue;
        map.set(id, row.senha_hash ? "ativo" : "convite_pendente");
      }
      return map;
    },
    enabled: enablePortalStatus,
    staleTime: 1000 * 60 * 3,
  });

  // Ids de clientes que têm ao menos um projeto ativo (para o filtro com/sem projeto).
  const clienteIdsComProjetoQuery = useQuery({
    queryKey: ["cliente-ids-com-projeto"],
    queryFn: async () => {
      const { data, error } = await supabase.from("projetos").select("cliente_id").is("deleted_at", null);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.cliente_id).filter(Boolean) as string[]);
    },
    enabled: enableListQueries,
    staleTime: 1000 * 60 * 3,
  });

  const checkPortalAccess = async (clienteId: string) => {
    const { data, error } = await supabase
      .from("cliente_portal_accounts")
      .select("id")
      .eq("cliente_id", clienteId)
      .eq("ativo", true)
      .limit(1)
      .maybeSingle();
    if (error) throw error;

    return !!data;
  };

  const invitePortalMutation = useMutation({
    mutationFn: async ({
      clienteId,
      email,
      nome,
      empresaId,
    }: {
      clienteId: string;
      email: string;
      nome?: string;
      /** Só o ultra_admin: empresa dona do cliente quando não é a dele (auditado no servidor). */
      empresaId?: string;
    }) => {
      const { data, error: fnError } = await supabase.functions.invoke("invite-cliente-portal", {
        body: {
          cliente_id: clienteId,
          email,
          ...(nome ? { nome } : {}),
          ...(empresaId ? { empresa_id: empresaId } : {}),
        },
      });

      if (fnError) throw await erroDoInvoke(fnError);
      if (data?.error) throw new ErroDaFunction(data.error);

      return { email: data.email as string };
    },
    onError: (error: Error) => {
      toast.error("Não foi possível criar o acesso", { description: descricaoDoErro(error) });
    },
  });

  const resetPortalPasswordMutation = useMutation({
    mutationFn: async ({
      clienteId,
      nomeCliente,
      accountId,
      empresaId,
    }: {
      clienteId: string;
      nomeCliente: string;
      empresaId?: string;
      /** Qual acesso do cliente (vários por cliente, SPEC 164). */
      accountId?: string;
    }) => {
      const { data, error: fnError } = await supabase.functions.invoke("reset-cliente-portal-password", {
        body: {
          cliente_id: clienteId,
          nome_cliente: nomeCliente,
          ...(accountId ? { account_id: accountId } : {}),
          ...(empresaId ? { empresa_id: empresaId } : {}),
        },
      });

      if (fnError) throw await erroDoInvoke(fnError);
      if (data?.error) throw new ErroDaFunction(data.error);

      return { email: data.email as string };
    },
    onError: (error: Error) => {
      toast.error("Não foi possível redefinir a senha", {
        description: descricaoDoErro(error),
      });
    },
  });

  const fetchPortalEmail = async (clienteId: string) => {
    const { data, error } = await supabase
      .from("cliente_portal_accounts")
      .select("email")
      .eq("cliente_id", clienteId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;

    return data?.email ?? null;
  };

  const revokePortalMutation = useMutation({
    mutationFn: async (clienteId: string) => {
      const { error } = await supabase
        .from("cliente_portal_accounts")
        .update({ ativo: false })
        .eq("cliente_id", clienteId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Acesso ao portal revogado");
    },
    onError: (error: Error) => {
      toast.error("Não foi possível revogar o acesso", { description: descricaoDoErro(error) });
    },
  });

  return {
    clientes: clientesQuery.data ?? [],
    isLoading: clientesQuery.isLoading,
    isError: clientesQuery.isError,
    refetch: clientesQuery.refetch,
    portalStatusPorCliente: portalStatusQuery.data ?? new Map<string, PortalStatus>(),
    isPortalStatusError: portalStatusQuery.isError,
    clienteIdsComProjeto: clienteIdsComProjetoQuery.data ?? new Set<string>(),
    upsertCliente: upsertMutation.mutateAsync,
    isSaving: upsertMutation.isPending,
    deleteCliente: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    checkPortalAccess,
    invitePortal: invitePortalMutation.mutateAsync,
    isInvitingPortal: invitePortalMutation.isPending,
    resetPortalPassword: resetPortalPasswordMutation.mutateAsync,
    isResettingPortal: resetPortalPasswordMutation.isPending,
    revokePortalAccess: revokePortalMutation.mutateAsync,
    isRevokingPortal: revokePortalMutation.isPending,
    fetchPortalEmail,
  };
};
