import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { aplicarPlanoFluxoNoProjeto } from "@/hooks/useProjetoDisciplinas";
import { formatDateLocal } from "@/lib/businessDays";
import { parseCapacidadeError, type CapacidadeErro } from "@/lib/capacidade";
import { documentoParaIa } from "@/lib/documentoParaIa";
import { normalizarCelula } from "@/lib/planilha";
import { monitoring } from "@/lib/monitoring";
import { lerErro } from "@/lib/registroUpload";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";
import { montarDisciplinas, type ProjetoLido, type PropostaLida } from "../lib/importarProjetos";

/** Manda a proposta para leitura (SPEC 202). Nada é gravado: devolve os dados para conferir. */
export function useLerProposta() {
  return useMutation({
    mutationFn: async (file: File): Promise<PropostaLida> => {
      const { data, error } = await supabase.functions.invoke("proposta-ler", { body: await documentoParaIa(file) });
      if (error) throw new Error((await lerErro(error)).mensagem);
      const lido = (data as { lido: PropostaLida | null } | null)?.lido;
      if (!lido) throw new Error("Não parece uma proposta. Tente outro arquivo ou crie o projeto à mão.");
      return lido;
    },
  });
}

export interface ResultadoDaImportacao {
  /** `ProjetoLido.id` do que já foi criado. */
  criados: string[];
  falhas: { nome: string; erro: unknown }[];
  /** O plano encheu no meio: os que faltam não foram tentados. */
  capacidade: CapacidadeErro | null;
  /** Clientes que não puderam ser ligados (sem permissão de cadastro ou nome repetido). */
  semCliente: number;
}

/** Nome do cliente → id. Cadastra os que faltam; nome igual em dois cadastros é dúvida e fica sem ligação. */
async function ligarClientes(nomes: string[], empresaId: string): Promise<Map<string, string>> {
  const pedidos = new Map(nomes.map((n) => [normalizarCelula(n), n]));
  if (pedidos.size === 0) return new Map();
  const { data, error } = await supabase.from("clientes").select("id, nome, sobrenome").is("deleted_at", null);
  if (error) throw error;
  const achados = new Map<string, Set<string>>();
  for (const c of data ?? []) {
    for (const nome of new Set([c.nome, `${c.nome} ${c.sobrenome ?? ""}`].map(normalizarCelula))) {
      achados.set(nome, (achados.get(nome) ?? new Set()).add(c.id));
    }
  }
  const ids = new Map<string, string>();
  const novos: { id: string; nome: string; empresa_id: string }[] = [];
  for (const [chave, nome] of pedidos) {
    const iguais = achados.get(chave);
    if (iguais?.size === 1) ids.set(chave, [...iguais][0]);
    else if (!iguais) novos.push({ id: crypto.randomUUID(), nome, empresa_id: empresaId });
  }
  if (novos.length > 0) {
    const { error: erroNovos } = await supabase.from("clientes").insert(novos);
    // Quem cria projeto pode não cadastrar cliente: o projeto entra mesmo assim.
    if (erroNovos) monitoring.captureException(erroNovos, { contexto: "importar_projetos_clientes" });
    else for (const n of novos) ids.set(normalizarCelula(n.nome), n.id);
  }
  return ids;
}

async function criarProjeto(
  p: ProjetoLido,
  clienteId: string | undefined,
  veValor: boolean,
  fluxos: FluxoDisciplinaTemplate[][]
): Promise<void> {
  const { data, error } = await supabase.rpc("create_projeto_completo", {
    p_codigo: "",
    p_nome: p.nome.trim(),
    p_cliente_id: (clienteId ?? null) as unknown as string,
    p_data_inicio: p.inicio ?? undefined,
    p_data_previsao: p.previsao ?? undefined,
    p_data_final: p.conclusao ?? undefined,
    p_valor_contrato: veValor ? (p.valor ?? 0) : (null as unknown as number),
    p_localizacao: p.local ?? "",
    p_area_m2: p.area ?? 0,
  });
  // O erro vai inteiro: o `hint` diz o limite do plano.
  if (error) throw error;
  const id = data as string;
  try {
    const novas = montarDisciplinas(p, fluxos, formatDateLocal(new Date()));
    if (novas.length > 0) await aplicarPlanoFluxoNoProjeto(id, { novas, encaixadas: [] });
    if (p.status !== "Planejamento") {
      const { error: erroStatus } = await supabase.from("projetos").update({ status: p.status }).eq("id", id);
      if (erroStatus) throw erroStatus;
    }
  } catch (e) {
    // Sem projeto pela metade: quem tentar de novo não encontra um repetido.
    await supabase.from("projetos").delete().eq("id", id);
    throw e;
  }
}

/** Cria os projetos conferidos, um por vez, e conta quantos já foram. */
export function useImportarProjetos(fluxos: FluxoDisciplinaTemplate[][]) {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const { can } = usePermissions();
  const [feitos, setFeitos] = useState(0);

  const mutation = useMutation({
    mutationFn: async (projetos: ProjetoLido[]): Promise<ResultadoDaImportacao> => {
      setFeitos(0);
      const empresaId = profile?.empresa_id;
      if (!empresaId) throw new Error("Empresa não encontrada");
      const clientes = await ligarClientes(
        projetos.flatMap((p) => (p.cliente ? [p.cliente] : [])),
        empresaId
      );
      const r: ResultadoDaImportacao = { criados: [], falhas: [], capacidade: null, semCliente: 0 };
      for (const p of projetos) {
        const clienteId = p.cliente ? clientes.get(normalizarCelula(p.cliente)) : undefined;
        try {
          await criarProjeto(p, clienteId, can("financeiro"), fluxos);
          r.criados.push(p.id);
          if (p.cliente && !clienteId) r.semCliente++;
        } catch (e) {
          r.capacidade = parseCapacidadeError(e);
          if (r.capacidade) break;
          monitoring.captureException(e, { contexto: "importar_projetos" });
          r.falhas.push({ nome: p.nome, erro: e });
        }
        setFeitos((n) => n + 1);
      }
      return r;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["projetos"] });
      void queryClient.invalidateQueries({ queryKey: ["clientes"] });
      // Senão a dica "Crie um projeto" aparece para quem acabou de criar.
      void queryClient.invalidateQueries({ queryKey: ["onboarding-progress"] });
    },
  });
  return { ...mutation, feitos };
}
