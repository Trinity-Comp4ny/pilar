import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toPrioridade, type Prioridade, type StatusBucket } from "@/lib/tarefas/status";
import type { LinkItem } from "@/components/LinksEditor";
import type { Json, TablesUpdate } from "@/integrations/supabase/types";
import { otimista, semOItem } from "@/lib/otimista";

export type PessoaOpcao = { id: string; nome: string; avatarUrl?: string | null; profileId?: string | null };

/** Comentário estruturado da tarefa (spec 013). */
export type Comentario = {
  id: string;
  texto: string;
  autor: string;
  /** Id do usuário (auth) que escreveu; ausente nos comentários antigos. */
  autorId?: string;
  data: string;
  mencionados?: string[];
};

export type DisciplinaItem = {
  id: string;
  titulo: string;
  status_bucket: StatusBucket;
  status_raw: string | null;
  prioridade: Prioridade;
  prazo: string | null;
  projeto_id: string;
  projeto_nome: string;
  responsavel_id: string | null;
  responsavel_nome: string | null;
  labels: string[];
  links: LinkItem[];
};

export type TarefaItem = {
  id: string;
  /** Número curto sequencial por empresa (estilo "#42"), para identificar/buscar. */
  numero: number;
  titulo: string;
  descricao: string | null;
  status: StatusBucket;
  prioridade: Prioridade;
  /** Quem criou (auth.uid). Null em tarefa criada pelo Campo. Decide quem pode editar. */
  created_by: string | null;
  /** Primário (o primeiro responsável), mantido para compat/otimista. */
  responsavel_id: string | null;
  /** Conjunto de responsáveis (tabela ponte tarefa_responsaveis). */
  responsaveis: PessoaOpcao[];
  projeto_id: string | null;
  projeto_disciplina_id?: string | null;
  retrabalho?: boolean;
  portal_entrega_id?: string | null;
  etapa_id: string | null;
  /** Obra e serviço do cronograma (SPEC 111). Nulos em tarefa avulsa. */
  obra_id: string | null;
  obra_frente_id: string | null;
  prazo: string | null;
  /** Horário no dia do prazo ("HH:mm:ss" do banco). Sem início a tarefa é de dia inteiro. */
  hora_inicio?: string | null;
  hora_fim?: string | null;
  horas_estimadas: number | null;
  horas_reais: number | null;
  labels: string[];
  links: LinkItem[];
  comentarios: Comentario[];
  projeto: { id: string; nome: string } | null;
  /** Tarefa do cronograma da obra (spec 111): obra e "Fase › Etapa › Serviço". */
  obra: { id: string; nome: string } | null;
  obra_caminho: string | null;
};

export type TarefaInput = {
  titulo: string;
  descricao?: string | null;
  status: StatusBucket;
  prioridade?: Prioridade;
  /** Legado/primário: quando `responsaveis` não vem, vira o único responsável. */
  responsavel_id?: string | null;
  /** Conjunto de responsáveis (ids de pessoa). Fonte de verdade da ponte. */
  responsaveis?: string[];
  projeto_id?: string | null;
  projeto_disciplina_id?: string | null;
  retrabalho?: boolean;
  portal_entrega_id?: string | null;
  etapa_id?: string | null;
  /** Tarefa que nasce numa obra (aba Tarefas da obra, SPEC 140). */
  obra_id?: string | null;
  /** Serviço do cronograma da obra; precisa ser da mesma obra e não pode ser fase. */
  obra_frente_id?: string | null;
  prazo?: string | null;
  hora_inicio?: string | null;
  hora_fim?: string | null;
  horas_estimadas?: number | null;
  horas_reais?: number | null;
  labels?: string[];
  links?: LinkItem[];
  comentarios?: Comentario[];
};

/** Chave de cache estável p/ um conjunto de pessoas: ordem não importa. */
const chavePessoas = (pessoaIds: string[] | null) => (pessoaIds ? [...pessoaIds].sort() : null);

const KEY = {
  pessoas: ["meu-trabalho", "pessoas"] as const,
  disciplinas: (pessoaIds: string[] | null) => ["meu-trabalho", "disciplinas", chavePessoas(pessoaIds)] as const,
  tarefas: (pessoaIds: string[] | null) => ["meu-trabalho", "tarefas", chavePessoas(pessoaIds)] as const,
};

/** Query key de `usePessoasEmpresa`, para invalidar de fora (ex.: depois de trocar o avatar_url). */
export const PESSOAS_EMPRESA_QUERY_KEY = KEY.pessoas;

/** Query keys de tarefas/disciplinas, para patch otimista de fora deste módulo. */
export const tarefasQueryKey = KEY.tarefas;
export const disciplinasQueryKey = KEY.disciplinas;

export { useMinhaPessoa } from "@/hooks/useMinhaPessoa";

/** Projetos da empresa (id + nome) para vincular numa tarefa. RLS escopa. */
export function useProjetosLite() {
  return useQuery({
    queryKey: ["meu-trabalho", "projetos-lite"],
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<PessoaOpcao[]> => {
      const { data, error } = await supabase.from("projetos").select("id, nome").is("deleted_at", null).order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Pessoas da empresa, para o filtro. RLS já escopa por empresa. */
export function usePessoasEmpresa() {
  return useQuery({
    queryKey: KEY.pessoas,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<PessoaOpcao[]> => {
      const { data, error } = await supabase
        .from("pessoas")
        .select("id, nome, profile_id, profiles!pessoas_profile_id_fkey(avatar_url)")
        .is("deleted_at", null)
        .order("nome");
      if (error) throw error;
      // profile_id é opcional (pessoa sem login não tem profile); sem foto, o
      // AvatarStack cai para iniciais.
      return (data ?? []).map(({ id, nome, profile_id, profiles }) => ({
        id,
        nome,
        avatarUrl: profiles?.avatar_url ?? null,
        profileId: profile_id,
      }));
    },
  });
}

/**
 * Disciplinas sob responsabilidade das pessoas selecionadas (aba Projetos).
 * pessoaIds null = pessoa do usuário logado (a RPC resolve o default). Mais de
 * um id: uma chamada por pessoa (a RPC só aceita uma de cada vez), mesclando e
 * removendo duplicatas — raro ter mais de um responsável na mesma disciplina,
 * mas não impossível.
 */
export function useDisciplinas(pessoaIds: string[] | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: KEY.disciplinas(pessoaIds),
    enabled: options?.enabled ?? true,
    staleTime: 2 * 60 * 1000,
    queryFn: async (): Promise<DisciplinaItem[]> => {
      const ids = pessoaIds && pessoaIds.length > 0 ? pessoaIds : [undefined];
      const resultados = await Promise.all(
        ids.map(async (id) => {
          const { data, error } = await supabase.rpc("get_minhas_disciplinas", { p_pessoa_id: id });
          if (error) throw error;
          return data ?? [];
        })
      );
      const vistos = new Set<string>();
      const linhas = resultados.flat().filter((d) => {
        if (vistos.has(d.id)) return false;
        vistos.add(d.id);
        return true;
      });
      return linhas.map((d) => ({
        id: d.id,
        titulo: d.titulo,
        status_bucket: d.status_bucket as StatusBucket,
        status_raw: d.status_raw,
        prioridade: toPrioridade(d.prioridade),
        prazo: d.prazo,
        projeto_id: d.projeto_id,
        projeto_nome: d.projeto_nome,
        responsavel_id: d.responsavel_id ?? null,
        responsavel_nome: d.responsavel_nome ?? null,
        labels: d.labels ?? [],
        links: (d.links as unknown as LinkItem[]) ?? [],
      }));
    },
  });
}

/** Grava o status canônico de uma disciplina a partir do balde de UI (D2). */
export function useSetDisciplinaStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ disciplinaId, bucket }: { disciplinaId: string; bucket: StatusBucket }) => {
      const { error } = await supabase.rpc("set_disciplina_status", {
        p_disciplina_id: disciplinaId,
        p_bucket: bucket,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["meu-trabalho", "disciplinas"] }),
  });
}

const TAREFA_SELECT =
  "id, numero, titulo, descricao, status, prioridade, created_by, responsavel_id, projeto_id, projeto_disciplina_id, retrabalho, portal_entrega_id, etapa_id, obra_id, obra_frente_id, prazo, hora_inicio, hora_fim, horas_estimadas, horas_reais, labels, links, comentarios, projeto:projetos(id, nome), responsaveis:tarefa_responsaveis(pessoa:pessoas(id, nome)), obra:obras(id, nome), servico:obra_frente!tarefas_obra_frente_id_fkey(nome, etapa:parent_id(nome, fase:parent_id(nome)))" as const;

type TarefaRowSelect = {
  status: string;
  prioridade: string | null;
  labels: string[] | null;
  links: Json | null;
  comentarios: Json | null;
  projeto: { id: string; nome: string } | { id: string; nome: string }[] | null;
  responsaveis: { pessoa: PessoaOpcao | PessoaOpcao[] | null }[] | null;
  obra?: { id: string; nome: string } | { id: string; nome: string }[] | null;
  servico?: NoCaminho | NoCaminho[] | null;
};

type NoCaminho = { nome: string; etapa?: NoCaminho | NoCaminho[] | null; fase?: NoCaminho | NoCaminho[] | null };

const umSo = <X>(v: X | X[] | null | undefined): X | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** "Fase › Etapa › Serviço" a partir do embed serviço → etapa → fase. */
function caminhoDoServico(servico: NoCaminho | null): string | null {
  if (!servico) return null;
  const etapa = umSo(servico.etapa);
  const fase = umSo(etapa?.fase);
  return [fase?.nome, etapa?.nome, servico.nome].filter(Boolean).join(" › ");
}

function paraTarefaItem<T extends TarefaRowSelect>(t: T): TarefaItem {
  const { responsaveis, servico, ...rest } = t;
  return {
    ...rest,
    status: t.status as StatusBucket,
    prioridade: toPrioridade(t.prioridade),
    responsaveis: (responsaveis ?? [])
      .map((r) => (Array.isArray(r.pessoa) ? r.pessoa[0] : r.pessoa))
      .filter((p): p is PessoaOpcao => !!p),
    labels: t.labels ?? [],
    links: (t.links as unknown as LinkItem[]) ?? [],
    comentarios: (t.comentarios as unknown as Comentario[]) ?? [],
    projeto: Array.isArray(t.projeto) ? (t.projeto[0] ?? null) : t.projeto,
    obra: umSo(t.obra),
    obra_caminho: caminhoDoServico(umSo(servico)),
  } as unknown as TarefaItem;
}

/**
 * Tarefas avulsas (aba Tarefas). "Minhas tarefas" = tarefas em que a pessoa é
 * responsável (via ponte), nunca as que ela só criou pra outro executar — não
 * inflar o filtro com tarefas delegadas.
 *
 * `pessoaIds`: `null` = sem filtro (mostra tudo que a RLS libera); array = só
 * as tarefas de quem está nele. Array VAZIO (não null) é o caso de "eu"
 * selecionado sem ter uma `pessoa` vinculada (comum em admin/ultra_admin) —
 * filtro ativo que não bate com ninguém, então o resultado é vazio, nunca
 * "sem filtro" (senão a RLS, que libera tudo pra admin, mostraria a empresa
 * inteira mesmo filtrando "eu").
 */
export function useTarefas(pessoaIds: string[] | null, projetoId?: string) {
  return useQuery({
    queryKey: projetoId ? [...tarefasQueryKey(pessoaIds), projetoId] : tarefasQueryKey(pessoaIds),
    staleTime: 60 * 1000,
    queryFn: async (): Promise<TarefaItem[]> => {
      let q = supabase.from("tarefas").select(TAREFA_SELECT).order("prazo", { ascending: true, nullsFirst: false });

      if (projetoId) q = q.eq("projeto_id", projetoId);

      if (pessoaIds !== null) {
        if (pessoaIds.length === 0) return [];
        const { data: vinc, error: eVinc } = await supabase
          .from("tarefa_responsaveis")
          .select("tarefa_id")
          .in("pessoa_id", pessoaIds);
        if (eVinc) throw eVinc;
        const idsResponsavel = [...new Set((vinc ?? []).map((r) => r.tarefa_id))];
        if (idsResponsavel.length === 0) return [];
        q = q.in("id", idsResponsavel);
      }

      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map(paraTarefaItem);
    },
  });
}

/**
 * Uma tarefa pelo id, para abrir pelo link de uma notificação (`?tarefa=`) mesmo
 * quando ela não está no filtro atual da lista. `null` = não existe ou a RLS não
 * libera para quem está logado (spec 103).
 */
export function useTarefaPorId(id: string | null) {
  return useQuery({
    queryKey: ["meu-trabalho", "tarefa", id],
    enabled: !!id,
    queryFn: async (): Promise<TarefaItem | null> => {
      const { data, error } = await supabase
        .from("tarefas")
        .select(TAREFA_SELECT)
        .eq("id", id as string)
        .maybeSingle();
      if (error) throw error;
      return data ? paraTarefaItem(data) : null;
    },
  });
}

/**
 * Reescreve o conjunto de responsáveis de uma tarefa na ponte (apaga e reinsere,
 * simples e idempotente). RLS valida empresa/tenant nos dois lados.
 */
async function syncResponsaveis(tarefaId: string, empresaId: string, pessoaIds: string[]) {
  const { error: eDel } = await supabase.from("tarefa_responsaveis").delete().eq("tarefa_id", tarefaId);
  if (eDel) throw eDel;
  if (pessoaIds.length === 0) return;
  const rows = pessoaIds.map((pid) => ({ tarefa_id: tarefaId, pessoa_id: pid, empresa_id: empresaId }));
  const { error: eIns } = await supabase.from("tarefa_responsaveis").insert(rows);
  if (eIns) throw eIns;
}

export function useTarefaMutations() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["meu-trabalho", "tarefas"] });
    // Tarefa da obra também aparece no cronograma da obra (spec 111).
    qc.invalidateQueries({ queryKey: ["obra_tarefas"] });
  };

  const criar = useMutation({
    mutationFn: async (input: TarefaInput) => {
      const empresaId = profile?.empresa_id;
      if (!empresaId) throw new Error("Sem empresa no perfil");
      const responsaveis = input.responsaveis ?? (input.responsavel_id ? [input.responsavel_id] : []);
      const { data, error } = await supabase
        .from("tarefas")
        .insert({
          empresa_id: empresaId,
          titulo: input.titulo,
          descricao: input.descricao ?? null,
          status: input.status,
          prioridade: input.prioridade ?? "media",
          responsavel_id: responsaveis[0] ?? null,
          projeto_id: input.projeto_id ?? null,
          projeto_disciplina_id: input.projeto_disciplina_id ?? null,
          retrabalho: input.retrabalho ?? false,
          portal_entrega_id: input.portal_entrega_id ?? null,
          etapa_id: input.etapa_id ?? null,
          obra_id: input.obra_id ?? null,
          obra_frente_id: input.obra_frente_id ?? null,
          prazo: input.prazo ?? null,
          hora_inicio: input.hora_inicio ?? null,
          hora_fim: input.hora_fim ?? null,
          horas_estimadas: input.horas_estimadas ?? null,
          horas_reais: input.horas_reais ?? null,
          labels: input.labels ?? [],
          links: (input.links ?? []) as unknown as Json,
          comentarios: (input.comentarios ?? []) as unknown as Json,
        })
        .select("id")
        .single();
      if (error) throw error;
      await syncResponsaveis(data.id, empresaId, responsaveis);
      return data.id;
    },
    onSuccess: invalidate,
  });

  const atualizar = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<TarefaInput> }) => {
      // Monta só os campos presentes; links/comentarios (jsonb) precisam de cast.
      const patch: TablesUpdate<"tarefas"> = {};
      if (input.titulo !== undefined) patch.titulo = input.titulo;
      if (input.descricao !== undefined) patch.descricao = input.descricao;
      if (input.status !== undefined) patch.status = input.status;
      if (input.prioridade !== undefined) patch.prioridade = input.prioridade;
      if (input.projeto_id !== undefined) patch.projeto_id = input.projeto_id;
      if (input.projeto_disciplina_id !== undefined) patch.projeto_disciplina_id = input.projeto_disciplina_id;
      if (input.retrabalho !== undefined) patch.retrabalho = input.retrabalho;
      if (input.etapa_id !== undefined) patch.etapa_id = input.etapa_id;
      if (input.obra_frente_id !== undefined) patch.obra_frente_id = input.obra_frente_id;
      if (input.prazo !== undefined) patch.prazo = input.prazo;
      if (input.hora_inicio !== undefined) patch.hora_inicio = input.hora_inicio;
      if (input.hora_fim !== undefined) patch.hora_fim = input.hora_fim;
      if (input.horas_estimadas !== undefined) patch.horas_estimadas = input.horas_estimadas;
      if (input.horas_reais !== undefined) patch.horas_reais = input.horas_reais;
      if (input.labels !== undefined) patch.labels = input.labels;
      if (input.links !== undefined) patch.links = input.links as unknown as Json;
      if (input.comentarios !== undefined) patch.comentarios = input.comentarios as unknown as Json;
      // Responsáveis: `responsaveis` (multi) tem prioridade; o primário acompanha.
      const responsaveis =
        input.responsaveis !== undefined
          ? input.responsaveis
          : input.responsavel_id !== undefined
            ? input.responsavel_id
              ? [input.responsavel_id]
              : []
            : null;
      if (responsaveis !== null) patch.responsavel_id = responsaveis[0] ?? null;

      if (Object.keys(patch).length > 0) {
        const { error } = await supabase.from("tarefas").update(patch).eq("id", id);
        if (error) throw error;
      }
      if (responsaveis !== null) {
        const empresaId = profile?.empresa_id;
        if (!empresaId) throw new Error("Sem empresa no perfil");
        await syncResponsaveis(id, empresaId, responsaveis);
      }
    },
    // Também na falha: quem chama já mostrou o valor novo, e ele não foi salvo.
    onSettled: invalidate,
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tarefas").delete().eq("id", id);
      if (error) throw error;
    },
    ...otimista<string>(qc, ["meu-trabalho", "tarefas"], semOItem),
    onSuccess: invalidate,
  });

  return { criar, atualizar, excluir };
}
