// Dados da estimativa de obra (SPEC 136, BEZ-18). O que volta do banco como jsonb passa por schema antes
// de chegar à tela: ficha ou resultado fora do formato viram `null`, e a tela mostra o estado de erro.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lerAmbientes, type AmbienteConferido } from "@/lib/ambientesDoCliente";
import { errorMessage } from "@/lib/errors";
import type { Json, TablesUpdate } from "@/integrations/supabase/types";
import { calcularEscopo } from "@/pages/obras/estimativa/escopo/motor";
import { lerFichaDeEscopo } from "@/schemas/estimativaEscopo";
import { lerAjustes, lerCub, lerParametros, lerPrecosSinapi } from "@/lib/estimativaObra";
import type {
  AdicionalId,
  AjustesEmpresa,
  CubLinha,
  Ficha,
  Parametros,
  PrecoSinapi,
  Premissas,
  ResultadoEstimativa,
} from "@/schemas/estimativaObra";
import { lerFichaDoBanco, lerPremissasDoBanco, lerResultadoDoBanco } from "./lib";
import type { FaseDaObra } from "./obraDaEstimativa";

type StatusEstimativa = "rascunho" | "enviada" | "virou_obra";

export interface EstimativaResumo {
  id: string;
  nome: string;
  clienteNome: string | null;
  /** Lead de onde a estimativa nasceu, quando houve. */
  leadNome: string | null;
  /** Proposta de onde a estimativa nasceu, quando houve. */
  propostaTitulo: string | null;
  status: StatusEstimativa;
  versaoAtual: number;
  ficha: Ficha | null;
  resultado: ResultadoEstimativa | null;
  /** Preenchido quando é uma estimativa por escopo (SPEC 176), que tem tela própria. */
  escopo?: { uf: string; total: number } | null;
  atualizadoEm: string;
}

export interface EstimativaCompleta extends Omit<EstimativaResumo, "leadNome" | "propostaTitulo"> {
  premissas: Premissas;
  obraId: string | null;
  criadoEm: string;
}

export interface VersaoEstimativa {
  id: string;
  versao: number;
  nota: string | null;
  resultado: ResultadoEstimativa | null;
  parametrosValidados: boolean;
  criadoEm: string;
}

const CHAVE = ["estimativas-obra"] as const;

const paraJson = (valor: unknown) => valor as Json;

async function empresaDoUsuario(): Promise<string> {
  const { data } = await supabase.rpc("get_user_empresa_id");
  if (!data) throw new Error("Usuário não vinculado a uma empresa");
  return data;
}

function lerResumoDeEscopo(bruto: unknown): EstimativaResumo["escopo"] {
  const ficha = lerFichaDeEscopo(bruto);
  return ficha ? { uf: ficha.uf, total: calcularEscopo(ficha.linhas, ficha.bdiPct).total } : null;
}

export function useEstimativas() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: async (): Promise<EstimativaResumo[]> => {
      const { data, error } = await supabase
        .from("estimativas_obra")
        .select(
          "id, nome, cliente_nome, status, versao_atual, ficha, resultado, updated_at, leads(nome, sobrenome), propostas(titulo)"
        )
        .order("updated_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []).map((l) => ({
        id: l.id,
        nome: l.nome,
        clienteNome: l.cliente_nome,
        leadNome: l.leads ? [l.leads.nome, l.leads.sobrenome].filter(Boolean).join(" ") : null,
        propostaTitulo: l.propostas?.titulo ?? null,
        status: l.status as StatusEstimativa,
        versaoAtual: l.versao_atual,
        ficha: lerFichaDoBanco(l.ficha),
        resultado: lerResultadoDoBanco(l.resultado),
        escopo: lerResumoDeEscopo(l.ficha),
        atualizadoEm: l.updated_at,
      }));
    },
    staleTime: 30_000,
  });
}

export interface LeadParaEstimar {
  id: string;
  nomeCompleto: string;
  clienteId: string | null;
}

/** O lead que originou a estimativa (`?lead=` na tela nova). Lead de outra empresa ou inexistente volta como nulo. */
export function useLeadParaEstimar(leadId: string | null) {
  return useQuery({
    queryKey: ["estimativa-lead", leadId],
    enabled: !!leadId,
    queryFn: async (): Promise<LeadParaEstimar | null> => {
      const { data, error } = await supabase
        .from("leads")
        .select("id, nome, sobrenome, empresa_lead, cliente_id")
        .eq("id", leadId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const pessoa = [data.nome, data.sobrenome].filter(Boolean).join(" ");
      return { id: data.id, nomeCompleto: data.empresa_lead || pessoa, clienteId: data.cliente_id };
    },
    staleTime: 60_000,
  });
}

export interface PropostaParaEstimar {
  id: string;
  titulo: string;
  /** Cliente da proposta; sem cliente cadastrado, o nome do lead. */
  nomeCliente: string;
  leadId: string | null;
  clienteId: string | null;
  areaM2: number | null;
  /** Ambientes do projeto do cliente conferidos na proposta (SPEC 210). */
  ambientes: AmbienteConferido[];
}

/** A proposta que originou a estimativa (`?proposta=` na tela nova). De outra empresa ou inexistente, volta nulo. */
export function usePropostaParaEstimar(propostaId: string | null) {
  return useQuery({
    queryKey: ["estimativa-proposta", propostaId],
    enabled: !!propostaId,
    queryFn: async (): Promise<PropostaParaEstimar | null> => {
      const { data, error } = await supabase
        .from("propostas")
        .select(
          "id, titulo, area_m2, lead_id, cliente_id, clientes(nome), leads(nome, sobrenome, empresa_lead), proposta_projeto_lido(ambientes)"
        )
        .eq("id", propostaId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const lead = data.leads;
      const nomeDoLead = lead ? lead.empresa_lead || [lead.nome, lead.sobrenome].filter(Boolean).join(" ") : "";
      return {
        id: data.id,
        titulo: data.titulo,
        nomeCliente: data.clientes?.nome || nomeDoLead,
        leadId: data.lead_id,
        clienteId: data.cliente_id,
        areaM2: data.area_m2,
        ambientes: lerAmbientes(data.proposta_projeto_lido?.ambientes),
      };
    },
    staleTime: 60_000,
  });
}

export function useEstimativa(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE, id],
    enabled: !!id,
    queryFn: async (): Promise<EstimativaCompleta | null> => {
      const { data, error } = await supabase.from("estimativas_obra").select("*").eq("id", id!).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        nome: data.nome,
        clienteNome: data.cliente_nome,
        status: data.status as StatusEstimativa,
        versaoAtual: data.versao_atual,
        ficha: lerFichaDoBanco(data.ficha),
        premissas: lerPremissasDoBanco(data.premissas),
        resultado: lerResultadoDoBanco(data.resultado),
        escopo: lerResumoDeEscopo(data.ficha),
        obraId: data.obra_id,
        criadoEm: data.created_at,
        atualizadoEm: data.updated_at,
      };
    },
  });
}

export interface NovaEstimativa {
  nome: string;
  clienteNome: string | null;
  /** Lead de origem (botão "Estimar obra" do lead) e o cliente já cadastrado dele. */
  leadId?: string | null;
  clienteId?: string | null;
  /** Proposta de origem (botão "Estimar obra" da proposta). */
  propostaId?: string | null;
  ficha: Ficha;
  premissas: Premissas;
  resultado: ResultadoEstimativa | null;
}

export function useCriarEstimativa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (nova: NovaEstimativa): Promise<string> => {
      const { data, error } = await supabase
        .from("estimativas_obra")
        .insert({
          empresa_id: await empresaDoUsuario(),
          nome: nova.nome,
          cliente_nome: nova.clienteNome,
          lead_id: nova.leadId ?? null,
          proposta_id: nova.propostaId ?? null,
          cliente_id: nova.clienteId ?? null,
          ficha: paraJson(nova.ficha),
          premissas: paraJson(nova.premissas),
          resultado: paraJson(nova.resultado),
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE }),
  });
}

export interface AlteracaoEstimativa {
  nome?: string;
  clienteNome?: string | null;
  ficha?: Ficha;
  premissas?: Premissas;
  resultado?: ResultadoEstimativa | null;
}

export function useAtualizarEstimativa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...mudanca }: AlteracaoEstimativa & { id: string }): Promise<void> => {
      const patch: TablesUpdate<"estimativas_obra"> = {};
      if (mudanca.nome !== undefined) patch.nome = mudanca.nome;
      if (mudanca.clienteNome !== undefined) patch.cliente_nome = mudanca.clienteNome;
      if (mudanca.ficha !== undefined) patch.ficha = paraJson(mudanca.ficha);
      if (mudanca.premissas !== undefined) patch.premissas = paraJson(mudanca.premissas);
      if (mudanca.resultado !== undefined) patch.resultado = paraJson(mudanca.resultado);
      const { data, error } = await supabase.from("estimativas_obra").update(patch).eq("id", id).select("id");
      if (error) throw error;
      // A RLS não dá erro quando recusa: devolve zero linhas.
      if (!data || data.length === 0) throw new Error("Não foi possível salvar a estimativa");
    },
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: CHAVE });
      void qc.invalidateQueries({ queryKey: [...CHAVE, v.id] });
    },
  });
}

export function useExcluirEstimativa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const { error } = await supabase.from("estimativas_obra").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE }),
  });
}

export function useVersoes(estimativaId: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE, estimativaId, "versoes"],
    enabled: !!estimativaId,
    queryFn: async (): Promise<VersaoEstimativa[]> => {
      const { data, error } = await supabase
        .from("estimativa_obra_versoes")
        .select("id, versao, nota, resultado, parametros_validados, created_at")
        .eq("estimativa_id", estimativaId!)
        .order("versao", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((v) => ({
        id: v.id,
        versao: v.versao,
        nota: v.nota,
        resultado: lerResultadoDoBanco(v.resultado),
        parametrosValidados: v.parametros_validados,
        criadoEm: v.created_at,
      }));
    },
  });
}

export interface NovaVersao {
  estimativaId: string;
  nota: string | null;
  ficha: Ficha;
  premissas: Premissas;
  resultado: ResultadoEstimativa;
}

/** Grava o snapshot imutável. O número da versão quem dá é o banco. */
export function useSalvarVersao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: NovaVersao): Promise<void> => {
      const { error } = await supabase.from("estimativa_obra_versoes").insert({
        empresa_id: await empresaDoUsuario(),
        estimativa_id: v.estimativaId,
        nota: v.nota,
        ficha: paraJson(v.ficha),
        premissas: paraJson(v.premissas),
        resultado: paraJson(v.resultado),
        parametros_validados: v.resultado.parametrosValidados,
      });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: [...CHAVE, v.estimativaId] });
      void qc.invalidateQueries({ queryKey: CHAVE });
    },
  });
}

const CHAVE_PARAMETROS = ["estimativa-parametros"] as const;
const CHAVE_AJUSTES = ["estimativa-ajustes"] as const;

/** Parâmetros do motor (global) e se já foram validados. */
export function useParametrosDoMotor() {
  return useQuery({
    queryKey: CHAVE_PARAMETROS,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("estimativa_parametros")
        .select("parametros, validado_em")
        .eq("id", "default")
        .single();
      if (error) throw error;
      const lido = lerParametros(data.parametros);
      if (!lido.ok) throw new Error(lido.mensagem);
      return { parametros: lido.parametros, validado: data.validado_em !== null };
    },
    staleTime: 5 * 60_000,
  });
}

/** Tabela de preços da empresa (ajustes sobre a referência). `null` = a empresa ainda não definiu nada. */
export function useAjustesDaEmpresa() {
  return useQuery({
    queryKey: CHAVE_AJUSTES,
    queryFn: async (): Promise<AjustesEmpresa | null> => {
      const { data, error } = await supabase.from("estimativa_ajustes_empresa").select("adicionais").maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const lido = lerAjustes({ adicionais: data.adicionais });
      if (!lido.ok) throw new Error(lido.mensagem);
      return lido.valor;
    },
    staleTime: 5 * 60_000,
  });
}

/**
 * Grava (ou tira, com `ajuste` nulo) o valor da empresa para um item. Lê a tabela de novo antes de mesclar, para
 * não apagar o que outro admin mudou depois de a tela abrir. A RLS só deixa o admin da empresa escrever.
 */
export function useSalvarAjusteEmpresa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ajuste }: { id: AdicionalId; ajuste: Record<string, unknown> | null }): Promise<void> => {
      const empresaId = await empresaDoUsuario();
      const { data: atual, error: erroLeitura } = await supabase
        .from("estimativa_ajustes_empresa")
        .select("adicionais")
        .maybeSingle();
      if (erroLeitura) throw erroLeitura;
      const lido = lerAjustes({ adicionais: atual?.adicionais ?? {} });
      if (!lido.ok) throw new Error(lido.mensagem);
      const adicionais = { ...lido.valor.adicionais };
      if (ajuste) adicionais[id] = ajuste;
      else delete adicionais[id];
      const { data, error } = await supabase
        .from("estimativa_ajustes_empresa")
        .upsert({ empresa_id: empresaId, adicionais: paraJson(adicionais) }, { onConflict: "empresa_id" })
        .select("empresa_id");
      if (error) throw error;
      // A RLS não dá erro quando recusa: devolve zero linhas.
      if (!data || data.length === 0) throw new Error("Só quem administra a empresa pode mudar a tabela de preços");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_AJUSTES }),
  });
}

/** Nome de quem fez cada mudança, pelo id guardado no ajuste. Sem acesso ao perfil, a tela mostra só a data. */
export function useNomesDosUsuarios(ids: string[]) {
  const unicos = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["estimativa-ajustes-nomes", unicos],
    enabled: unicos.length > 0,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase.from("profiles").select("id, first_name, last_name").in("id", unicos);
      if (error) throw error;
      return Object.fromEntries(
        (data ?? []).map((p) => [p.id, [p.first_name, p.last_name].filter(Boolean).join(" ") || "Usuário"])
      );
    },
    staleTime: 5 * 60_000,
  });
}

// ── Insumos do cálculo: CUB, parâmetros e ajustes da empresa ─────────────────

export type Insumos =
  | { estado: "carregando" }
  | { estado: "erro"; mensagem: string }
  | {
      estado: "ok";
      cub: CubLinha[];
      parametros: Parametros;
      ajustes: AjustesEmpresa | null;
      precosSinapi: PrecoSinapi[];
      validado: boolean;
    };

/** Códigos do SINAPI que o motor consulta: itens do catálogo e insumos das composições. */
function codigosUsadosNoMotor(p: Parametros): number[] {
  const codigos = new Set<number>();
  for (const a of Object.values(p.adicionais)) {
    if (!a) continue;
    if (a.sinapi) codigos.add(a.sinapi.codigo);
    if (a.tipo === "por_composicao") for (const i of a.insumos) codigos.add(i.codigo);
  }
  return [...codigos].sort((x, y) => x - y);
}

/** Tudo que o motor precisa além da ficha: CUB, parâmetros, ajustes da empresa e preços do SINAPI. Um erro em qualquer parte vira um erro só, com a causa. */
export function useInsumosDaEstimativa(): Insumos {
  const cub = useQuery({
    queryKey: ["estimativa-cub"],
    queryFn: async (): Promise<CubLinha[]> => {
      const { data, error } = await supabase
        .from("cub_valores")
        .select("uf, subtipo, padrao, mes_base, valor_m2, regime")
        .order("mes_base", { ascending: false })
        .limit(10_000);
      if (error) throw error;
      const lido = lerCub(data ?? []);
      if (!lido.ok) throw new Error(lido.mensagem);
      return lido.valor;
    },
    staleTime: 5 * 60_000,
  });

  const parametros = useParametrosDoMotor();

  const ajustes = useAjustesDaEmpresa();

  // A tabela do SINAPI guarda todos os insumos (5 mil por mês); o motor só precisa dos que o catálogo e as
  // composições citam, dos últimos meses.
  const codigosSinapi = parametros.data ? codigosUsadosNoMotor(parametros.data.parametros) : null;
  const precosSinapi = useQuery({
    queryKey: ["estimativa-precos-sinapi", codigosSinapi],
    enabled: codigosSinapi !== null,
    queryFn: async (): Promise<PrecoSinapi[]> => {
      const desde = new Date();
      desde.setMonth(desde.getMonth() - 4);
      const linhas: unknown[] = [];
      // O PostgREST devolve no máximo 1.000 linhas por pedido: lê em páginas.
      for (let de = 0; de < 50_000; de += 1000) {
        const { data, error } = await supabase
          .from("sinapi_precos_insumo")
          .select("codigo, uf, regime, mes_base, valor, origem, descricao, unidade")
          .in("codigo", codigosSinapi ?? [])
          .gte("mes_base", `${desde.getFullYear()}-${String(desde.getMonth() + 1).padStart(2, "0")}-01`)
          .order("mes_base", { ascending: false })
          .order("codigo")
          .order("uf")
          .order("regime")
          .range(de, de + 999);
        if (error) throw error;
        linhas.push(...(data ?? []));
        if ((data?.length ?? 0) < 1000) break;
      }
      const lido = lerPrecosSinapi(linhas);
      if (!lido.ok) throw new Error(lido.mensagem);
      return lido.valor;
    },
    staleTime: 5 * 60_000,
  });

  const erro = cub.error ?? parametros.error ?? ajustes.error ?? precosSinapi.error;
  // PostgREST rejeita com objeto simples, não Error: `errorMessage` lê o `.message` das duas formas.
  if (erro) return { estado: "erro", mensagem: errorMessage(erro, "Falha ao carregar") };
  if (!cub.data || !parametros.data || ajustes.data === undefined || !precosSinapi.data) {
    return { estado: "carregando" };
  }
  return {
    estado: "ok",
    cub: cub.data,
    parametros: parametros.data.parametros,
    ajustes: ajustes.data,
    precosSinapi: precosSinapi.data,
    validado: parametros.data.validado,
  };
}

export interface CriarObraDaEstimativa {
  estimativaId: string;
  obra: {
    nome: string;
    cep?: string;
    cidade?: string;
    localizacao?: string;
    latitude?: number | null;
    longitude?: number | null;
    taxa_administracao_pct: number;
    data_inicio_prevista: string;
    data_fim_prevista: string;
  };
  fases: FaseDaObra[];
}

/**
 * SPEC 136, requisito 11 (BEZ-19): cria a obra, o cronograma e o previsto por etapa numa transação só (RPC
 * `criar_obra_da_estimativa`) e devolve o id da obra. A estimativa passa a "Virou obra".
 */
export function useCriarObraDaEstimativa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ estimativaId, obra, fases }: CriarObraDaEstimativa): Promise<string> => {
      const { data, error } = await supabase.rpc("criar_obra_da_estimativa", {
        p_estimativa_id: estimativaId,
        p_obra: paraJson(obra),
        p_fases: paraJson(fases),
      });
      if (error) throw error;
      if (!data) throw new Error("Não foi possível criar a obra");
      return data;
    },
    onSuccess: (_obraId, v) => {
      void qc.invalidateQueries({ queryKey: CHAVE });
      void qc.invalidateQueries({ queryKey: [...CHAVE, v.estimativaId] });
      void qc.invalidateQueries({ queryKey: ["obras"] });
    },
  });
}
