import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// O esquema do servidor usa o zod do Deno; aqui ele roda com o zod do app, sem cópia do esquema.
vi.mock("../../../supabase/functions/_shared/schemas.ts", async () => ({ z: (await import("zod")).z }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import type { EntidadeComFormulario } from "@/components/cadastro/FormulariosDoApp";
import type { DraftCampos } from "./chatTipos";
import { acharPorNome, preencher, temFormulario } from "./preencher";

// Caminho em variável: o tsc do app não compila código do Deno, só o teste o carrega.
const CAMINHO: string = "../../../supabase/functions/ai-chat/schemas.ts";
const esquemas: Record<string, unknown> = await import(/* @vite-ignore */ CAMINHO);

type ComShape = { shape: Record<string, { shape: Record<string, unknown> }> };
const EXTRACAO: Record<EntidadeComFormulario, [ComShape, string]> = {
  cliente: [esquemas.ClienteExtractionSchema as ComShape, "cliente"],
  fornecedor: [esquemas.FornecedorExtractionSchema as ComShape, "fornecedor"],
  pessoa: [esquemas.PessoaExtractionSchema as ComShape, "pessoa"],
  lead: [esquemas.LeadExtractionSchema as ComShape, "lead"],
  conta: [esquemas.ContaExtractionSchema as ComShape, "conta"],
  cartao: [esquemas.CartaoExtractionSchema as ComShape, "cartao"],
  receita: [esquemas.ReceitaExtractionSchema as ComShape, "receita"],
  despesa: [esquemas.DespesaExtractionSchema as ComShape, "despesa"],
  projeto: [esquemas.ProjetoExtractionSchema as ComShape, "projeto"],
  aditivo: [esquemas.AditivoExtractionSchema as ComShape, "aditivo"],
};

const LISTAS = {
  categorias: [{ id: "cat", nome: "Material" }],
  projetos: [
    { id: "proj-b", nome: "Residência Lima Anexo" },
    { id: "proj", nome: "Residência Lima" },
  ],
  clientes: [{ id: "cli", nome: "Construtora Lima" }],
  fornecedores: [{ id: "for", nome: "Papelaria Central" }],
  contas: [{ id: "con", nome: "Principal" }],
  cartoes: [{ id: "car", nome: "Visa", tipo: "credito" }],
};
const valorDe = (f: ReturnType<typeof preencher>, rotulo: string) => f.linhas.find((l) => l.rotulo === rotulo)?.valor;

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-31T12:00:00") }));
afterEach(() => vi.useRealTimers());

describe("o chat e o formulário do app têm os mesmos campos", () => {
  // Pega o campo que o agente passou a extrair e ninguém levou para o formulário: sumiria calado.
  it.each(Object.entries(EXTRACAO))(
    "%s: todo campo extraído tem destino no formulário",
    (entidade, [esquema, chave]) => {
      const extraidos = Object.keys(esquema.shape[chave].shape);
      expect(extraidos.length).toBeGreaterThan(0);
      const lidos = new Set<string>();
      const espiao = new Proxy({ status: "Pago" } as Record<string, unknown>, {
        get: (alvo, campo) => {
          lidos.add(String(campo));
          return alvo[String(campo)];
        },
      });
      preencher(entidade as EntidadeComFormulario, espiao as DraftCampos, LISTAS);
      expect(extraidos.filter((c) => !lidos.has(c))).toEqual([]);
    }
  );

  it("só o que não tem formulário no app fica com campos do chat", () => {
    const simples = ["categoria", "centro_custo", "proposta", "marco", "disciplina", "folha"];
    expect(simples.filter(temFormulario)).toEqual([]);
    expect(Object.keys(EXTRACAO).every(temFormulario)).toBe(true);
  });
});

describe("lançamento", () => {
  it("troca nomes por ids e fica pronto para um toque", () => {
    const f = preencher(
      "despesa",
      {
        descricao: "Papel A1",
        valor: 248.9,
        data_vencimento: "2027-01-10",
        fornecedor_nome: "papelaria",
        categoria_nome: "Material",
        projeto_nome: "Residência Lima",
      },
      LISTAS
    );
    expect(f.falta).toBeUndefined();
    expect(f.campos).toMatchObject({
      valor: 248.9,
      fornecedor_id: "for",
      categoria_id: "cat",
      projeto_id: "proj",
      status: "Pendente",
      em_grupo: false,
    });
    expect(f.inicial).toMatchObject({ fornecedorId: "for", clienteId: "", projetoId: "proj", parcelas: "1" });
    expect(valorDe(f, "Vencimento")).toBe("10/01/2027");
  });

  it("sem vencimento vale hoje, igual ao formulário; data que não é data é ignorada", () => {
    const f = preencher("receita", { descricao: "Sinal", valor: 100, data_vencimento: "amanhã" });
    expect(f.campos.data_vencimento).toBe("2026-12-31");
  });

  it("quitado: com uma conta só, usa ela; com várias, pede", () => {
    const pago = { descricao: "Papel", valor: 10, status: "Pago", data_pagamento: "2026-12-28" };
    const uma = preencher("despesa", pago, LISTAS);
    expect(uma.falta).toBeUndefined();
    expect(uma.campos).toMatchObject({ conta_id: "con", status: "Pago", data_pagamento: "2026-12-28" });
    const duas = preencher("despesa", pago, { ...LISTAS, contas: [...LISTAS.contas, { id: "c2", nome: "Reserva" }] });
    expect(duas.falta).toMatch(/Conta obrigatória/);
  });

  it("receita recebida: o banco diz Recebido, o formulário diz Recebida", () => {
    const f = preencher("receita", { descricao: "Sinal", valor: 10, status: "Recebido" }, LISTAS);
    expect(f.campos).toMatchObject({ status: "Recebido", data_recebimento: "2026-12-31" });
    expect(f.inicial).toMatchObject({ status: "Recebida" });
  });

  it("no cartão nasce pendente e sem conta; cartão desconhecido manda para o formulário", () => {
    const base = { descricao: "Licença", valor: 90, status: "Pago" };
    const f = preencher("despesa", { ...base, cartao_nome: "visa" }, LISTAS);
    expect(f.campos).toMatchObject({ cartao_id: "car", status: "Pendente", conta_id: undefined });
    expect(f.inicial).toMatchObject({ formaPagamento: "Cartão de Crédito", contaId: "" });
    expect(preencher("despesa", { ...base, cartao_nome: "Elo" }, LISTAS).falta).toBe("Escolha o cartão");
  });

  it("parcelado marca o grupo, mostra a parcela e respeita o limite do formulário", () => {
    const f = preencher("receita", { descricao: "Contrato", valor: 3000, parcelas: 3 }, LISTAS);
    expect(f.campos).toMatchObject({ parcelas: 3, em_grupo: true });
    expect(valorDe(f, "Parcelas")).toMatch(/^3x de R\$\s1\.000,00$/);
    expect(preencher("receita", { descricao: "C", valor: 1, parcelas: 90 }).falta).toMatch(/entre 1 e 60/);
  });

  it("nome sem cadastro aparece como sem cadastro, e valor zerado não passa", () => {
    const f = preencher("despesa", { descricao: "X", valor: 0, fornecedor_nome: "Loja Nova" }, LISTAS);
    expect(valorDe(f, "Fornecedor")).toBe("Loja Nova (sem cadastro)");
    expect(f.falta).toMatch(/maior que zero/);
  });
});

describe("cadastros", () => {
  const rita = { primeiro_nome: "Rita", sobrenome: "Alves", email: "rita@exemplo.com", cargo: "Projetista" };
  const pessoa = (extra: object) => preencher("pessoa", { ...rita, ...extra } as DraftCampos);

  it("pessoa segue a validação do formulário", () => {
    expect(pessoa({}).falta).toBeUndefined();
    expect(pessoa({ cargo: null }).falta).toBe("Cargo é obrigatório");
    expect(pessoa({ tipo_contrato: "PJ" }).falta).toBe("CNPJ é obrigatório para PJ");
    expect(pessoa({ tipo_contrato: "Estágio", salario_fixo: 1500 }).campos).toMatchObject({
      tipo_contrato: "estagiario",
      salario_fixo: 1500,
    });
  });

  it("lead confere e-mail e CNPJ", () => {
    expect(preencher("lead", { nome: "Ana" }).falta).toBeUndefined();
    expect(preencher("lead", { nome: "Ana", email: "ana@" }).falta).toBe("Confira o e-mail");
    expect(preencher("lead", { nome: "Ana", cnpj: "11111111111111" }).falta).toBe("Confira o CNPJ");
  });

  it("conta pede banco e cartão pede os dias", () => {
    expect(preencher("conta", { nome: "Principal" }).falta).toBe("Informe o banco");
    expect(preencher("cartao", { nome: "Visa" }).falta).toBe("Informe o fechamento e o vencimento");
    expect(preencher("cartao", { nome: "Visa", dia_fechamento: 3, dia_vencimento: 10 }).falta).toBeUndefined();
  });

  it("projeto e aditivo sempre passam pelo formulário", () => {
    const p = preencher("projeto", { nome: "Casa", cliente_nome: "lima", valor_contrato: 1000 }, LISTAS);
    expect(p.falta).toBeTruthy();
    expect(p.inicial).toMatchObject({ nome: "Casa", cliente_id: "cli" });
    const a = preencher(
      "aditivo",
      {
        projeto_nome: "Residência Lima",
        descricao: "Mais um pavimento",
        justificativa: "Pedido do cliente",
        itens: [{ descricao: "Estrutura", disciplina: "Estrutural", horas: 10, custo: 1000 }, { descricao: " " }],
      } as DraftCampos,
      LISTAS
    );
    expect(a.inicial).toEqual({
      projetoId: "proj",
      descricao: "Mais um pavimento",
      motivo: "Pedido do cliente\n\n- Estrutura, Estrutural, 10 h",
      valor: 1300,
    });
  });

  it("nome igual ganha de nome parecido", () => {
    expect(acharPorNome(LISTAS.projetos, undefined, "residência lima")?.id).toBe("proj");
    expect(acharPorNome(LISTAS.projetos, undefined, "")).toBeUndefined();
  });
});
