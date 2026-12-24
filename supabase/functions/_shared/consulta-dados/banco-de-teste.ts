/** Banco em memória com o pedaço do PostgREST que o motor usa. Só para testes e avaliações. */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

type Linha = Record<string, unknown>;

export function bancoDeTeste(
  tabelas: Record<string, Linha[]>,
  acessos: { financeiro?: boolean; folha?: boolean; modulos?: string[] } = {},
  /** Linhas por página que o servidor devolve, mesmo que se peça mais. */
  maxLinhas = 1000
) {
  const leituras: { tabela: string; colunas: string[] }[] = [];
  const db = {
    from(tabela: string) {
      let linhas = tabelas[tabela] ?? [];
      let colunas: string[] = [];
      const builder = {
        select(cols: string) {
          colunas = cols.split(",").map((c) => c.trim());
          leituras.push({ tabela, colunas });
          return builder;
        },
        eq(coluna: string, valor: unknown) {
          linhas = linhas.filter((l) => l[coluna] === valor);
          return builder;
        },
        is(coluna: string, valor: null) {
          linhas = linhas.filter((l) => (l[coluna] ?? null) === valor);
          return builder;
        },
        order(coluna: string) {
          linhas = [...linhas].sort((a, b) => String(a[coluna]).localeCompare(String(b[coluna])));
          return builder;
        },
        range(de: number, ate: number) {
          const fim = Math.min(ate + 1, de + maxLinhas);
          const data = linhas.slice(de, fim).map((l) => Object.fromEntries(colunas.map((c) => [c, l[c] ?? null])));
          return Promise.resolve({ data, count: linhas.length, error: null });
        },
      };
      return builder;
    },
    rpc(nome: string, args: { p_feature?: string }, opcoes?: { get?: boolean }) {
      if (!opcoes?.get) throw new Error(`${nome} precisa ser GET`);
      const data =
        nome === "can_view_financeiro"
          ? acessos.financeiro !== false
          : nome === "can_view_folha"
            ? acessos.folha !== false
            : !acessos.modulos || acessos.modulos.includes(String(args.p_feature));
      return Promise.resolve({ data, error: null });
    },
  };
  return { db: db as unknown as SupabaseClient, leituras };
}

const E = "e1";
const projeto = (id: string, nome: string, resto: Linha): Linha => ({ id, empresa_id: E, nome, ...resto });

/** Escritório pequeno, com as falhas de cadastro que aparecem na vida real. */
export function escritorioDeTeste(): Record<string, Linha[]> {
  return {
    projetos_safe: [
      projeto("p1", "390 - Casa Lima", {
        status: "Concluído",
        area_m2: 250.5,
        valor_contrato: 20000,
        cliente_id: "c1",
        data_inicio: "2026-02-01",
        data_previsao: "2026-05-01",
        data_final: "2026-05-11",
      }),
      projeto("p2", "391 - Galpão Norte", {
        status: "Concluído",
        area_m2: 1200,
        valor_contrato: 60000,
        cliente_id: "c2",
        data_inicio: "2025-11-10",
        data_previsao: "2026-03-01",
        data_final: "2026-02-20",
      }),
      projeto("p3", "392 - Loja Centro", {
        status: "Concluído",
        area_m2: 0,
        valor_contrato: 9000,
        cliente_id: "c1",
        data_inicio: "2026-03-01",
        data_final: "2026-06-30",
      }),
      projeto("p4", "393 - Clínica Sul", {
        status: "Concluído",
        area_m2: 480,
        valor_contrato: 30000,
        data_inicio: "2026-01-15",
        data_final: null,
      }),
      projeto("p5", "394 - Edifício Aurora", {
        status: "Em andamento",
        area_m2: 3100,
        valor_contrato: 150000,
        cliente_id: "c2",
        data_inicio: "2026-08-01",
        data_previsao: "2026-12-01",
      }),
      projeto("p6", "300 - Casa Antiga", {
        status: "Concluído",
        area_m2: 180,
        valor_contrato: 8000,
        data_inicio: "2025-01-01",
        data_final: "2025-06-01",
      }),
      projeto("p7", "Excluído", {
        status: "Concluído",
        area_m2: 999,
        data_final: "2026-04-01",
        deleted_at: "2026-05-01",
      }),
      {
        id: "x1",
        empresa_id: "outra",
        nome: "De outro escritório",
        status: "Concluído",
        area_m2: 7777,
        data_final: "2026-04-01",
      },
    ],
    clientes: [
      { id: "c1", empresa_id: E, nome: "Ana", sobrenome: "Lima" },
      { id: "c2", empresa_id: E, nome: "Construtora Norte", sobrenome: null },
    ],
    projeto_disciplinas: [
      {
        id: "d1",
        projeto_id: "p5",
        nome: "Estrutural",
        status: "Em Andamento",
        horas_estimadas: 80,
        horas_realizadas: 50,
      },
      {
        id: "d2",
        projeto_id: "p5",
        nome: "Elétrica",
        status: "em_andamento",
        horas_estimadas: 40,
        horas_realizadas: 0,
      },
      { id: "d3", projeto_id: "p7", nome: "Do excluído", status: "Concluído", horas_estimadas: 500 },
    ],
    lancamentos: [
      {
        tipo: "receita",
        descricao: "Parcela 1 Casa Lima",
        valor: 10000.1,
        status: "Recebido",
        data_vencimento: "2026-03-10",
        data_efetivacao: "2026-03-12",
        projeto_id: "p1",
        projeto_nome: "390 - Casa Lima",
      },
      {
        tipo: "receita",
        descricao: "Parcela 2 Casa Lima",
        valor: 9999.9,
        status: "Pendente",
        data_vencimento: "2026-12-10",
        projeto_id: "p1",
        projeto_nome: "390 - Casa Lima",
      },
      {
        tipo: "despesa",
        descricao: "Aluguel",
        valor: 3000,
        status: "Pago",
        data_vencimento: "2026-03-05",
        data_efetivacao: "2026-03-05",
        categoria_nome: "Aluguel",
      },
      { tipo: "despesa", descricao: "Cancelada", valor: 700, status: "Cancelado", data_vencimento: "2026-03-05" },
      {
        tipo: "despesa",
        descricao: "Fatura do cartão",
        valor: 800,
        status: "Pago",
        data_efetivacao: "2026-03-20",
        is_fatura_payment: true,
      },
      {
        tipo: "transferencia",
        descricao: "Entre contas",
        valor: 5000,
        status: "Concluída",
        data_efetivacao: "2026-03-08",
      },
    ].map((l, i) => ({ id: `l${i + 1}`, empresa_id: E, ...l })),
    contas: [
      { id: "ct1", empresa_id: E, nome: "Banco principal", banco: "Itaú", saldo_atual: 15000 },
      { id: "ct2", empresa_id: E, nome: "Caixa", saldo_atual: 2500 },
    ],
    obras: [{ id: "o1", empresa_id: E, nome: "Obra Aurora", status: "em_andamento", projeto_id: "p5" }],
    obra_frente: [
      { id: "f1", empresa_id: E, nome: "Fundação" },
      { id: "f2", empresa_id: E, nome: "Alvenaria" },
    ],
    obra_orcamento_etapa: [
      { id: "oe1", empresa_id: E, obra_id: "o1", obra_frente_id: "f1", valor_previsto: 50000 },
      { id: "oe2", empresa_id: E, obra_id: "o1", obra_frente_id: "f2", valor_previsto: 30000 },
    ],
    obra_conta_lancamento: [
      {
        id: "oc1",
        empresa_id: E,
        obra_id: "o1",
        obra_frente_id: "f1",
        tipo: "despesa",
        valor: 42000,
        data: "2026-09-01",
        descricao: "Concreto",
      },
      {
        id: "oc2",
        empresa_id: E,
        obra_id: "o1",
        tipo: "aporte",
        valor: 60000,
        data: "2026-08-20",
        descricao: "Aporte do cliente",
      },
    ],
    obra_material: [
      { id: "m1", empresa_id: E, nome: "Cimento", unidade: "saco" },
      { id: "m2", empresa_id: E, nome: "Areia", unidade: "m3" },
    ],
    obra_material_mov: [
      { id: "mm1", empresa_id: E, obra_id: "o1", obra_material_id: "m1", tipo: "entrada", quantidade: 100 },
      { id: "mm2", empresa_id: E, obra_id: "o1", obra_material_id: "m2", tipo: "entrada", quantidade: 6.5 },
    ],
    propostas: [
      {
        id: "pr1",
        empresa_id: E,
        titulo: "Casa Lima",
        status: "aceita",
        valor_proposto: 20000,
        created_at: "2026-01-10T12:00:00Z",
      },
      {
        id: "pr2",
        empresa_id: E,
        titulo: "Sobrado",
        status: "recusada",
        valor_proposto: 15000,
        created_at: "2026-02-10T12:00:00Z",
      },
      {
        id: "pr3",
        empresa_id: E,
        titulo: "Galpão",
        status: "aceita",
        valor_proposto: 60000,
        created_at: "2026-01-01T01:00:00Z",
      },
    ],
    pessoas_safe: [{ id: "u1", empresa_id: E, nome: "Bia", status: "ativo", horas_semanais: 40 }],
  };
}
