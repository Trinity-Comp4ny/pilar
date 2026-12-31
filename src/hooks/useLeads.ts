import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { onlyDigits } from "@/lib/maskUtils";
import { callUntypedRpc } from "@/lib/supabaseRpc";
import { analytics } from "@/lib/analytics";
import { perguntarEsforco } from "@/components/pesquisas/perguntarEsforco";
import { otimista, semOItem } from "@/lib/otimista";
import { conquista } from "@/components/motion/conquista";
import { useMoneyMask } from "@/hooks/useMoneyMask";

// Detecta violação do índice único de email por empresa (leads_empresa_email_uidx).
// Backstop do DB para a corrida que a checagem em JS não cobre.
function isDuplicateEmailError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { code?: string; message?: string };
  return e.code === "23505" && (e.message ?? "").includes("leads_empresa_email_uidx");
}

// Campos derivados do estágio destino: sair de "Perdido" limpa o motivo,
// entrar em "Ganho" carimba a data de conversão.
export function statusSideEffects(status: Lead["status"]): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  if (status !== "Perdido") fields.motivo_perda = null;
  if (status === "Ganho") fields.convertido_em = new Date().toISOString();
  return fields;
}

export interface Lead {
  id: string;
  nome: string;
  sobrenome?: string;
  email?: string;
  contato?: string;
  status: "Novo" | "Em contato" | "Proposta" | "Negociação" | "Ganho" | "Perdido";
  /** Coluna do funil (lead_etapas). O status deriva do bucket dela por trigger. */
  etapa_id?: string | null;
  origem?: string;
  cliente_id?: string;
  motivo_perda?: string;
  convertido_em?: string;
  valor_estimado?: number;
  responsavel_id?: string;
  previsao_fechamento?: string;
  empresa_lead?: string;
  cnpj?: string;
  notas?: string;
  proximo_passo?: string | null;
  proximo_passo_em?: string | null;
  sugestao_dispensada_em?: string | null;
  created_at?: string;
}

// Na edição, null limpa o campo; ausente mantém o valor atual.
export type LeadUpdate = { [K in keyof LeadInsert]?: LeadInsert[K] | null };

export interface LeadInsert {
  etapa_id?: string;
  nome: string;
  sobrenome?: string;
  email?: string;
  contato?: string;
  origem?: string;
  valor_estimado?: number;
  responsavel_id?: string;
  previsao_fechamento?: string;
  empresa_lead?: string;
  cnpj?: string;
  notas?: string;
  proximo_passo?: string;
  proximo_passo_em?: string;
  sugestao_dispensada_em?: string;
}

// ---------------------------------------------------------------------------
// Hook paginado — use para listagens grandes (1000+ leads).
// O hook original useLeads() continua funcionando sem alterações.
// ---------------------------------------------------------------------------

export interface UseLeadsPaginadosOptions {
  pageSize?: number;
  searchTerm?: string;
  statusFilter?: Lead["status"][];
  enabled?: boolean;
}

export function useLeadsPaginados(options: UseLeadsPaginadosOptions = {}) {
  const { pageSize = 20, searchTerm = "", statusFilter, enabled = true } = options;

  return useInfiniteQuery({
    queryKey: ["leads-paginados", pageSize, searchTerm, statusFilter],
    queryFn: async ({ pageParam = 0 }) => {
      // leads_safe mascara valor_estimado pra quem não tem can_view_financeiro()
      // (achado em QA: leads vazava valor pra qualquer membro do módulo).
      let query = supabase
        .from("leads_safe")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(pageParam * pageSize, (pageParam + 1) * pageSize - 1);

      if (searchTerm) {
        query = query.ilike("nome", `%${searchTerm}%`);
      }

      if (statusFilter && statusFilter.length > 0) {
        query = query.in("status", statusFilter);
      }

      const { data, error, count } = await query;
      if (error) throw error;
      return { data: (data ?? []) as Lead[], count: count ?? 0, page: pageParam };
    },
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((acc, p) => acc + p.data.length, 0);
      return loaded < lastPage.count ? allPages.length : undefined;
    },
    initialPageParam: 0,
    enabled,
  });
}

// ---------------------------------------------------------------------------

export const useLeads = () => {
  return useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      // leads_safe mascara valor_estimado pra quem não tem can_view_financeiro().
      const { data, error } = await supabase.from("leads_safe").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as Lead[];
    },
  });
};

export const useCreateLead = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (lead: LeadInsert) => {
      const { data: empresaId } = await supabase.rpc("get_user_empresa_id");

      // Sem responsável escolhido, o lead fica com quem o criou (evita órfãos).
      let responsavelId = lead.responsavel_id ?? null;
      if (!responsavelId) {
        const { data: auth } = await supabase.auth.getUser();
        responsavelId = auth.user?.id ?? null;
      }

      const { data, error } = await supabase
        .from("leads")
        .insert({
          nome: lead.nome ?? "",
          sobrenome: lead.sobrenome ?? null,
          email: lead.email?.trim() || null,
          contato: lead.contato,
          origem: lead.origem,
          valor_estimado: lead.valor_estimado ?? null,
          responsavel_id: responsavelId,
          previsao_fechamento: lead.previsao_fechamento ?? null,
          empresa_lead: lead.empresa_lead ?? null,
          cnpj: lead.cnpj ?? null,
          notas: lead.notas ?? null,
          status: "Novo",
          // Coluna escolhida no quadro; o gatilho do banco deriva o status dela.
          ...(lead.etapa_id ? { etapa_id: lead.etapa_id } : {}),
          empresa_id: empresaId,
        } as never)
        // Lista explícita: leads.valor_estimado não é legível pela API (só via leads_safe,
        // ADR 0046), e .select() sem colunas pediria todas e falharia.
        .select("id, nome, status, empresa_id, created_at")
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      analytics.track("lead_criado");
      void perguntarEsforco("lead");
      toast.success("Lead cadastrado", {
        description: "Novo lead foi adicionado com sucesso",
      });
    },
    onError: (err: unknown) => {
      toast.error("Erro ao salvar", {
        description: isDuplicateEmailError(err) ? "Já existe um lead ativo com este email." : getSafeErrorMessage(err),
      });
    },
  });
};

// Destino de um movimento: a coluna (o status deriva do bucket dela no banco).
export type EtapaDestino = { id: string; nome: string; bucket: Lead["status"] };

const fatosDoGanho = (lead: Lead, formatar: (v: number) => string) => [
  [lead.nome, lead.sobrenome].filter(Boolean).join(" "),
  lead.valor_estimado ? formatar(lead.valor_estimado) : null,
];

export const useUpdateLeadStatus = () => {
  const queryClient = useQueryClient();
  const formatCurrency = useMoneyMask();

  return useMutation({
    mutationFn: async ({
      leadId,
      etapa,
      extraFields,
    }: {
      leadId: string;
      etapa: EtapaDestino;
      extraFields?: Record<string, unknown>;
    }) => {
      // Só etapa_id: o trigger do banco deriva o status do bucket da coluna.
      const { error } = await supabase
        .from("leads")
        .update({ etapa_id: etapa.id, ...statusSideEffects(etapa.bucket), ...extraFields })
        .eq("id", leadId);

      if (error) throw error;
      return { leadId, etapa };
    },
    onMutate: async ({ leadId, etapa, extraFields }) => {
      await queryClient.cancelQueries({ queryKey: ["leads"] });

      const previous = queryClient.getQueryData<Lead[]>(["leads"]);

      queryClient.setQueryData(["leads"], (old: Lead[] | undefined) =>
        (old || []).map((lead) =>
          lead.id === leadId
            ? { ...lead, etapa_id: etapa.id, status: etapa.bucket, ...statusSideEffects(etapa.bucket), ...extraFields }
            : lead
        )
      );

      return { previous };
    },
    onSuccess: (_data, { leadId, etapa }, context) => {
      const antes = context?.previous?.find((l) => l.id === leadId);
      if (etapa.bucket === "Ganho" && antes && antes.status !== "Ganho") {
        conquista("Lead ganho", fatosDoGanho(antes, formatCurrency));
        return;
      }
      toast.success("Lead movido", {
        description: `Lead movido para ${etapa.nome}`,
      });
    },
    onError: (error: unknown, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["leads"], context.previous);
      }
      toast.error("Erro ao mover o lead", {
        description: getSafeErrorMessage(error),
      });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
  });
};

export type ConvertEnrichment = {
  cnpj: string | null;
  razao_social: string | null;
  endereco: string | null;
};

/**
 * Monta o objeto de update aplicado no cliente recém-criado a partir dos dados
 * enriquecidos (consulta de CNPJ). A tabela `clientes` guarda o documento em
 * `cpf_cnpj` (não `cnpj`) e só com dígitos, então o CNPJ é normalizado aqui.
 */
export function buildClienteEnrichmentUpdate(
  enrichment: ConvertEnrichment | null | undefined
): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  if (!enrichment) return updates;
  if (enrichment.cnpj) {
    const digits = onlyDigits(enrichment.cnpj);
    if (digits) {
      updates.cpf_cnpj = digits;
      // Cliente com CNPJ é pessoa jurídica; sem isso nasce com tipo_pessoa NULL.
      // "PJ" é o único valor que o CHECK clientes_tipo_pessoa_check aceita além de "PF".
      updates.tipo_pessoa = "PJ";
    }
  }
  if (enrichment.razao_social) updates.nome = enrichment.razao_social;
  if (enrichment.endereco) updates.endereco = enrichment.endereco;
  return updates;
}

export const useConvertLeadToClient = () => {
  const queryClient = useQueryClient();
  const formatCurrency = useMoneyMask();

  return useMutation({
    mutationFn: async ({
      leadId,
      enrichment,
      etapaId,
    }: {
      leadId: string;
      enrichment?: ConvertEnrichment | null;
      /** Coluna de Ganho escolhida no quadro; sem ela o RPC usa a primeira coluna de Ganho. */
      etapaId?: string | null;
    }) => {
      // Nunca copia o CNPJ cru (formatado) do lead: ele colide com o unique
      // parcial e tornava o lead inconvertível. O CNPJ limpo vem do enrichment
      // (lookup da Receita), aplicado no update abaixo.
      const { data, error } = await callUntypedRpc<string>("rpc_converter_lead_cliente", {
        p_lead_id: leadId,
        p_omit_cnpj: true,
      });

      if (error) throw error;

      if (etapaId) {
        const { error: moveError } = await supabase.from("leads").update({ etapa_id: etapaId }).eq("id", leadId);
        if (moveError) throw moveError;
      }

      if (enrichment && data) {
        const updates = buildClienteEnrichmentUpdate(enrichment);
        if (Object.keys(updates).length > 0) {
          const { error: updateError } = await supabase
            .from("clientes")
            .update(updates as never)
            .eq("id", data as string);
          if (updateError) throw updateError;
        }
      }

      return data;
    },
    onSuccess: (_data, { leadId }) => {
      const antes = queryClient.getQueryData<Lead[]>(["leads"])?.find((l) => l.id === leadId);
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      if (antes && antes.status !== "Ganho") {
        conquista("Lead ganho", [...fatosDoGanho(antes, formatCurrency), "Cliente criado"]);
        return;
      }
      toast.success("Lead convertido!", {
        description: "Cliente criado automaticamente a partir do lead.",
      });
    },
    onError: (err: unknown) => {
      toast.error("Erro na conversão", {
        description: getSafeErrorMessage(err),
      });
    },
  });
};

const LEAD_NAO_GRAVADO =
  "O lead não foi salvo. Recarregue a página e tente de novo; se continuar, peça acesso ao administrador.";

export const useUpdateLead = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: LeadUpdate }) => {
      const payload: Record<string, unknown> = { ...data };
      // Email vazio vira null para não colidir no índice único por empresa.
      if ("email" in payload) payload.email = (payload.email as string | null | undefined)?.trim() || null;
      const { data: rows, error } = await supabase
        .from("leads")
        .update(payload as never)
        .eq("id", id)
        .select("id");
      if (error) throw error;
      // RLS que filtra a linha não devolve erro, só 0 linhas: sem isso o
      // usuário veria "Lead atualizado" sem nada ter sido gravado.
      if (!rows?.length) throw new Error(LEAD_NAO_GRAVADO);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Lead atualizado");
    },
    onError: (err: unknown) => {
      const naoGravado = err instanceof Error && err.message === LEAD_NAO_GRAVADO;
      toast.error("Erro ao atualizar", {
        description: naoGravado
          ? LEAD_NAO_GRAVADO
          : isDuplicateEmailError(err)
            ? "Já existe um lead ativo com este email."
            : getSafeErrorMessage(err),
      });
    },
  });
};

export const useDeleteLead = () => {
  const queryClient = useQueryClient();
  const tirar = otimista<string>(queryClient, ["leads"], semOItem);

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("leads").update({ deleted_at: new Date().toISOString() }).eq("id", id);

      if (error) throw error;
    },
    onMutate: tirar.onMutate,
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Lead excluído", {
        action: {
          label: "Desfazer",
          onClick: async () => {
            const { error } = await supabase.from("leads").update({ deleted_at: null }).eq("id", id);
            if (error) {
              toast.error("Erro ao desfazer", { description: getSafeErrorMessage(error) });
              return;
            }
            queryClient.invalidateQueries({ queryKey: ["leads"] });
            toast.success("Exclusão desfeita");
          },
        },
      });
    },
    onError: (err: unknown, id, contexto) => {
      tirar.onError(err, id, contexto);
      toast.error("Erro ao excluir", { description: getSafeErrorMessage(err) });
    },
  });
};

export interface LeadMember {
  id: string;
  first_name: string;
  last_name: string;
}

export const useLeadMembers = () => {
  return useQuery({
    queryKey: ["lead-members"],
    queryFn: async () => {
      const { data: empresaId } = await supabase.rpc("get_user_empresa_id");
      const { data, error } = await supabase
        .from("profiles")
        .select("id, first_name, last_name")
        .eq("empresa_id", empresaId ?? "")
        .is("desativado_em", null)
        .order("first_name");
      if (error) throw error;
      return (data || []) as LeadMember[];
    },
  });
};

export const useCreatePropostaFromLead = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (lead: Lead) => {
      const { data: empresaId } = await supabase.rpc("get_user_empresa_id");
      if (!empresaId) throw new Error("Empresa não encontrada");

      const codigo = `PROP-${Date.now().toString(36).toUpperCase()}`;

      const { data: proposta, error } = await supabase
        .from("propostas")
        .insert({
          empresa_id: empresaId,
          lead_id: lead.id,
          titulo: `Proposta — ${lead.nome}`,
          codigo,
          status: "rascunho",
        })
        .select()
        .single();

      if (error) throw error;

      // Avança o lead para "Proposta" só se ele ainda está antes disso.
      // Nunca retrocede um lead que já passou (ex.: em "Negociação").
      if (lead.status === "Novo" || lead.status === "Em contato") {
        await supabase.from("leads").update({ status: "Proposta" }).eq("id", lead.id);
      }

      return proposta;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Proposta criada", { description: "Redirecionando para edição..." });
    },
    onError: (err: unknown) => {
      toast.error("Erro ao criar proposta", {
        description: err instanceof Error ? err.message : "Erro desconhecido",
      });
    },
  });
};
