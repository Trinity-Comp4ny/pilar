import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { otimista, semOItem } from "@/lib/otimista";

/**
 * Escopo lido da view escopos_safe (ADR 0046): valor do aditivo, custo do escopo e custo
 * dos itens vêm nulos para quem não tem acesso ao financeiro, e `pode_ver_valor` diz qual
 * é o caso. A tabela escopos não entrega essas colunas a ninguém pela API.
 */
export type EscopoRow = Omit<
  Tables<"escopos">,
  | "valor_aditivo"
  | "custo_estimado"
  | "origem_manual"
  // Rastro da resposta no portal: fica no banco, fora da view.
  | "resposta_cliente_id"
  | "resposta_cliente_ip"
  | "resposta_cliente_user_agent"
> & {
  valor_aditivo: number | null;
  custo_estimado: number | null;
  pode_ver_valor: boolean;
  escopo_itens: (Omit<Tables<"escopo_itens">, "custo"> & { custo: number | null })[];
};
export type OrcamentoFaseRow = Pick<
  Tables<"projeto_orcamento_fases">,
  "disciplina" | "horas_estimadas" | "custo_hora" | "custo_estimado"
>;
/** Aditivo pendente cruzando projetos (spec 084, aba Pendências de /agentes). */
export type PendenciaAditivo = EscopoRow & { projeto_nome: string };

const escoposKey = (projetoId: string) => ["escopos", projetoId] as const;
const orcamentoVivoKey = (projetoId: string) => ["projeto_orcamento_fases", projetoId] as const;
const pendenciasKey = ["escopos", "pendencias"] as const;

/** Escopo original + aditivos (qualquer status) de um projeto, com itens. */
export function useEscopos(projetoId: string | undefined) {
  return useQuery({
    queryKey: projetoId ? escoposKey(projetoId) : ["escopos", "sem-projeto"],
    enabled: !!projetoId,
    queryFn: async (): Promise<EscopoRow[]> => {
      const { data, error } = await supabase
        .from("escopos_safe")
        .select("*")
        .eq("projeto_id", projetoId!)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      // View: o gerador de tipos marca toda coluna como opcional e escopo_itens como Json.
      return (data ?? []) as unknown as EscopoRow[];
    },
    staleTime: 1000 * 60,
  });
}

/**
 * Todo aditivo aguardando decisão (rascunho/pendente_aprovacao), de qualquer projeto
 * da empresa (spec 084). Mesma fonte que EscopoTab lê por projeto — aqui cruza todos,
 * pra /agentes > Pendências não depender de abrir o projeto certo pra descobrir que
 * existe algo esperando.
 */
export function usePendenciasAgentes() {
  return useQuery({
    queryKey: pendenciasKey,
    queryFn: async (): Promise<PendenciaAditivo[]> => {
      const { data, error } = await supabase
        .from("escopos_safe")
        .select("*")
        .eq("tipo", "aditivo")
        .in("status", ["rascunho", "pendente_aprovacao"])
        .is("deleted_at", null)
        .or(`adiado_ate.is.null,adiado_ate.lte.${new Date().toISOString()}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((row) => {
        const { projeto_nome, ...escopo } = row as unknown as EscopoRow & { projeto_nome: string | null };
        return { ...escopo, projeto_nome: projeto_nome ?? "Projeto" };
      });
    },
    staleTime: 1000 * 30,
  });
}

/**
 * Orçamento vivo do projeto por disciplina (spec 083; fonte do card "Orçamento vivo" e
 * do guardião de margem, spec 081). Uma linha por disciplina que já tem orçamento
 * definido em projeto_orcamento_fases — disciplinas sem orçamento não aparecem aqui;
 * a tela junta com a lista de disciplinas do projeto pra mostrar todas.
 */
export function useOrcamentoFases(projetoId: string | undefined) {
  return useQuery({
    queryKey: projetoId ? orcamentoVivoKey(projetoId) : ["projeto_orcamento_fases", "sem-projeto"],
    enabled: !!projetoId,
    queryFn: async (): Promise<OrcamentoFaseRow[]> => {
      const { data, error } = await supabase
        .from("projeto_orcamento_fases")
        .select("disciplina, horas_estimadas, custo_hora, custo_estimado")
        .eq("projeto_id", projetoId!)
        .is("deleted_at", null);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60,
  });
}

/**
 * Define/atualiza o orçamento de uma disciplina (spec 083, destrava o guardião de
 * margem — ver spec 081). Upsert por projeto_id+disciplina, mesma unicidade que
 * handle_escopo_aprovado já respeita ao somar itens de aditivo aprovado nesta tabela.
 */
export function useSalvarOrcamentoFase(projetoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { disciplina: string; horasEstimadas: number; custoHora: number }): Promise<void> => {
      const { data: empresaId, error: empresaErr } = await supabase.rpc("get_user_empresa_id");
      if (empresaErr) throw empresaErr;
      if (!empresaId) throw new Error("Usuário não vinculado a uma empresa");
      const { error } = await supabase.from("projeto_orcamento_fases").upsert(
        {
          empresa_id: empresaId,
          projeto_id: projetoId,
          disciplina: params.disciplina,
          horas_estimadas: params.horasEstimadas,
          custo_hora: params.custoHora,
        },
        { onConflict: "projeto_id,disciplina" }
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: orcamentoVivoKey(projetoId) }),
  });
}

/**
 * Aprova um escopo (rascunho/pendente → aprovado). RLS já libera pra quem tem
 * projetos:editor; o trigger handle_escopo_aprovado (banco) soma os itens em
 * projeto_orcamento_fases e incrementa projetos.valor_contrato — nada disso
 * acontece aqui, é efeito colateral do UPDATE.
 *
 * `projetoId` vem por chamada (spec 084), não por instância do hook: a aba
 * Pendências cruza vários projetos com o mesmo hook, a aba Escopo só usa o seu.
 */
export function useAprovarEscopo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { escopoId: string; projetoId: string }): Promise<void> => {
      // Aprovação sem aprovador não serve de trilha: sem usuário, não grava.
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("Sessão expirada: faça login novamente para aprovar.");
      const { error } = await supabase
        .from("escopos")
        .update({ status: "aprovado", aprovado_por: user.id, aprovado_em: new Date().toISOString() })
        .eq("id", params.escopoId);
      if (error) throw error;
    },
    onSuccess: (_data, params) => {
      qc.invalidateQueries({ queryKey: escoposKey(params.projetoId) });
      qc.invalidateQueries({ queryKey: orcamentoVivoKey(params.projetoId) });
      // Aprovar soma o valor no contrato (trigger handle_escopo_aprovado): o cabeçalho
      // do detalhe (["projeto-detail", id]) e o quadro (["projetos"]) precisam recarregar.
      // Antes invalidava ["projeto", id], chave que nenhuma query usa, e o contrato
      // antigo ficava na tela até o reload (achado pelo E2E em 07/10).
      qc.invalidateQueries({ queryKey: ["projeto-detail", params.projetoId] });
      qc.invalidateQueries({ queryKey: ["projetos"] });
      qc.invalidateQueries({ queryKey: pendenciasKey });
    },
  });
}

/** Rejeita um escopo (rascunho/pendente → rejeitado). Não altera contrato nem orçamento. */
export function useRejeitarEscopo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { escopoId: string; projetoId: string }): Promise<void> => {
      const { error } = await supabase.from("escopos").update({ status: "rejeitado" }).eq("id", params.escopoId);
      if (error) throw error;
    },
    ...otimista<{ escopoId: string; projetoId: string }>(qc, pendenciasKey, (e, { escopoId }) => semOItem(e, escopoId)),
    onSuccess: (_data, params) => {
      qc.invalidateQueries({ queryKey: escoposKey(params.projetoId) });
      qc.invalidateQueries({ queryKey: ["projeto-timeline", params.projetoId] });
      qc.invalidateQueries({ queryKey: pendenciasKey });
    },
  });
}

/**
 * Adia uma pendência (aba Pendências) por N dias sem aprovar nem rejeitar (a única
 * alternativa antes disso era decidir na hora ou deixar acumulando na lista). Não muda
 * o status: o rascunho continua "em aberto" pro guardião de margem não gerar outro
 * pro mesmo projeto enquanto o usuário não decide de verdade.
 */
export function useAdiarEscopo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { escopoId: string; dias: number }): Promise<void> => {
      const adiadoAte = new Date(Date.now() + params.dias * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabase.from("escopos").update({ adiado_ate: adiadoAte }).eq("id", params.escopoId);
      if (error) throw error;
    },
    ...otimista<{ escopoId: string; dias: number }>(qc, pendenciasKey, (e, { escopoId }) => semOItem(e, escopoId)),
    onSuccess: () => qc.invalidateQueries({ queryKey: pendenciasKey }),
  });
}
