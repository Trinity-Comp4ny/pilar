import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";

// Do arquivo solto na conversa até as opções: quem lê é o leitor do app, e nada é gravado aqui.

const h = vi.hoisted(() => ({
  ler: vi.fn(),
  can: vi.fn((_f: string, _a: string) => true),
  resolve: (() => ({ data: [] })) as (q: ChainQuery) => ChainResult,
}));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  return { supabase: { from: createSupabaseFrom((q) => h.resolve(q)).from } };
});
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: h.can }) }));
vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));
vi.mock("@/components/cadastro/LeitoresDoApp", async () => ({
  NaoEComprovante: class extends Error {},
  useLerComprovante: () => ({ mutateAsync: h.ler }),
  lerProjetosDaPlanilha: (await import("@/pages/projetos/lib/importarProjetos")).lerProjetosDaPlanilha,
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { NaoEComprovante } from "@/components/cadastro/LeitoresDoApp";
import { arquivoDo, lembrarArquivo } from "./arquivos";
import type { ChatMessage, Etapa, PedidoLocal, RespostaLocal } from "./useChat";
import { useArquivos } from "./useArquivos";

const LIDO = {
  valor: 248.9,
  data: "2026-12-28",
  descricao: "Material",
  fornecedor_nome: "Papelaria Central",
  forma_pagamento: "PIX",
  pago: true,
};
function arquivo(nome: string, texto = "x", tipo = "") {
  const f = new File([texto], nome, { type: tipo });
  Object.defineProperty(f, "arrayBuffer", { value: async () => new TextEncoder().encode(texto).buffer });
  return f;
}

/** Anexa, envia e devolve o que apareceria na conversa. */
async function mandar(f: File, texto = "") {
  const etapas: Etapa[] = [];
  let pedido!: PedidoLocal;
  let resposta: RespostaLocal | undefined;
  const turnoLocal = vi.fn(async (p: PedidoLocal, resolver: (c: (e: Etapa) => void) => Promise<RespostaLocal>) => {
    pedido = p;
    resposta = await resolver((e) => etapas.push(e));
  });
  const { result } = renderHook(() => useArquivos({ turnoLocal, send: vi.fn(), messages: [] }));
  await act(async () => result.current.anexar(f));
  act(() => result.current.enviar(texto));
  await waitFor(() => expect(resposta).toBeDefined());
  expect(result.current.anexo).toBeNull();
  return { pedido, resposta: resposta!, etapas: etapas.map((e) => e.texto) };
}
const rotulos = (r: RespostaLocal) => r.leitura?.opcoes.map((o) => o.rotulo);

beforeEach(() => {
  vi.clearAllMocks();
  h.can.mockReturnValue(true);
  h.resolve = () => ({ data: [] });
  h.ler.mockResolvedValue(LIDO);
});

describe("anexar", () => {
  it.each([
    ["nota.docx", "x", "Mande uma planilha, um PDF ou uma imagem."],
    ["vazia.csv", "", "O arquivo está vazio."],
  ])("recusa %s com o motivo", (nome, texto, motivo) => {
    const { result } = renderHook(() => useArquivos({ turnoLocal: vi.fn(), send: vi.fn(), messages: [] }));
    act(() => result.current.anexar(arquivo(nome, texto)));
    expect(result.current.anexo).toBeNull();
    expect(toast.error).toHaveBeenCalledWith(expect.any(String), { description: motivo });
  });

  it("recusa PDF acima do que a leitura aceita", () => {
    const { result } = renderHook(() => useArquivos({ turnoLocal: vi.fn(), send: vi.fn(), messages: [] }));
    const f = arquivo("grande.pdf");
    Object.defineProperty(f, "size", { value: 7 * 1024 * 1024 });
    act(() => result.current.anexar(f));
    expect(toast.error).toHaveBeenCalledWith(expect.any(String), { description: "O limite para PDF é 6 MB." });
  });
});

describe("pergunta com o arquivo", () => {
  const preparar = (messages: ChatMessage[] = []) => {
    const chat = { turnoLocal: vi.fn(), send: vi.fn(), messages };
    return { chat, hook: renderHook(() => useArquivos(chat)).result };
  };

  it("vai para o agente com o arquivo, sem passar pelas opções da tela", () => {
    const { chat, hook } = preparar();
    act(() => hook.current.anexar(arquivo("contrato.pdf")));
    act(() => hook.current.enviar("Qual é a multa por atraso?", { projetoId: "p1" }));
    expect(chat.turnoLocal).not.toHaveBeenCalled();
    expect(chat.send).toHaveBeenCalledWith(
      "Qual é a multa por atraso?",
      { projetoId: "p1" },
      expect.objectContaining({ nome: "contrato.pdf", tipo: "pdf", chave: expect.any(String) })
    );
    expect(arquivoDo(chat.send.mock.calls[0][2].chave)?.name).toBe("contrato.pdf");
    expect(hook.current.anexo).toBeNull();
  });

  it("depois, 'importa' usa o arquivo que já está na conversa", () => {
    lembrarArquivo("k-reuso", arquivo("clientes.csv", "Nome\nAna"));
    const doArquivo = { nome: "clientes.csv", tipo: "planilha" as const, detalhe: "Planilha", chave: "k-reuso" };
    const { chat, hook } = preparar([{ id: "1", role: "user", content: "x", arquivo: doArquivo }]);
    expect(hook.current.reusar("Quantos são?")).toBe(false);
    expect(hook.current.reusar("agora importa essa planilha")).toBe(true);
    expect(chat.turnoLocal).toHaveBeenCalledOnce();
  });

  it("sem o arquivo na memória, 'importa' segue para o agente", () => {
    const { hook } = preparar([
      { id: "1", role: "user", content: "x", arquivo: { nome: "a.csv", tipo: "planilha", detalhe: "Planilha" } },
    ]);
    expect(hook.current.reusar("importa essa planilha")).toBe(false);
  });
});

describe("comprovante", () => {
  it("descreve, procura a despesa e oferece lançar primeiro", async () => {
    const { pedido, resposta, etapas } = await mandar(arquivo("pix.pdf"));
    expect(pedido).toMatchObject({
      content: "O que dá para fazer com isso?",
      arquivo: { nome: "pix.pdf", tipo: "pdf" },
    });
    expect(resposta.content.replace(/\s/g, " ")).toContain(
      "É um comprovante de R$ 248,90 para Papelaria Central, pago em 28/12/2026 (PIX). Não achei"
    );
    expect(rotulos(resposta)).toEqual(["Lançar como despesa", "Anexar a uma despesa"]);
    expect(resposta.lidoDe).toBe("do PDF");
    expect(etapas).toEqual(["Abrindo o arquivo", "Lendo o documento", "Procurando essa despesa"]);
    expect(arquivoDo(resposta.leitura!.chave)?.name).toBe("pix.pdf");
  });

  it("despesa do mesmo valor já lançada: anexar vem primeiro", async () => {
    h.resolve = () => ({ data: [{ id: "d1", descricao: "Papel A1", data_vencimento: "2026-12-28" }] });
    const { resposta } = await mandar(arquivo("foto.png", "x", "image/png"));
    expect(resposta.content).toContain("Já existe uma despesa desse valor: Papel A1, de 28/12/2026.");
    expect(rotulos(resposta)).toEqual(["Anexar a essa despesa", "Lançar como despesa"]);
  });

  it("boleto em aberto não é tratado como pago", async () => {
    h.ler.mockResolvedValue({ ...LIDO, pago: false });
    const { resposta } = await mandar(arquivo("boleto.pdf"));
    expect(resposta.content).toContain("É uma conta a pagar");
    expect(resposta.content).toContain("com vencimento em 28/12/2026");
  });

  it("não é comprovante: oferece montar o projeto", async () => {
    h.ler.mockRejectedValue(new NaoEComprovante("x"));
    const { resposta } = await mandar(arquivo("doc.pdf"));
    expect(resposta.leitura?.opcoes).toEqual([
      { acao: "importar", tipo: "projetos", rotulo: "Ler e montar o projeto" },
    ]);
  });

  it("proposta e extrato não gastam a leitura de comprovante", async () => {
    expect(rotulos((await mandar(arquivo("proposta.pdf"))).resposta)).toEqual(["Ler e montar o projeto"]);
    expect(rotulos((await mandar(arquivo("x.pdf"), "é o extrato do banco")).resposta)).toEqual(["Ler e conferir"]);
    expect(h.ler).not.toHaveBeenCalled();
  });

  it("falha do leitor chega com o motivo dele", async () => {
    h.ler.mockRejectedValue(new Error("Créditos de IA esgotados."));
    expect((await mandar(arquivo("pix.pdf"))).resposta).toEqual({ content: "Créditos de IA esgotados.", erro: true });
  });

  it("sem acesso ao Financeiro não lê nem oferece", async () => {
    h.can.mockReturnValue(false);
    const { resposta } = await mandar(arquivo("pix.pdf"));
    expect(h.ler).not.toHaveBeenCalled();
    expect(resposta.leitura).toBeUndefined();
    expect(resposta.content).toContain("Seu acesso não permite");
  });
});

describe("planilha", () => {
  it("conta novos e repetidos com a regra do importador", async () => {
    h.resolve = () => ({ data: [{ nome: "Ana", cpf_cnpj: null }] });
    const { resposta } = await mandar(arquivo("clientes.csv", "Nome;Telefone\nAna;1\nBeto;2\nCaio;3"));
    expect(resposta.content).toBe("A planilha tem 3 clientes. 2 são novos e 1 é repetido. Posso importar só os novos.");
    expect(rotulos(resposta)).toEqual(["Conferir e importar 2"]);
    expect(resposta.leitura?.repetidos).toEqual(["Ana"]);
  });

  it("tudo repetido: não oferece importar", async () => {
    h.resolve = () => ({ data: [{ nome: "Ana", cpf_cnpj: null }] });
    const { resposta } = await mandar(arquivo("clientes.csv", "Nome;Telefone\nAna;1"));
    expect(resposta.leitura?.opcoes).toEqual([]);
    expect(resposta.content).toContain("nada a importar");
  });

  it("projetos, lançamentos e OFX vão cada um ao seu importador", async () => {
    const projetos = await mandar(arquivo("a.csv", "Projeto;Prazo\nCasa Lima;10/01/2027"));
    expect(projetos.resposta.content).toBe("A planilha tem 1 projeto. É novo.");
    const caixa = await mandar(arquivo("b.csv", "Data;Valor\n01/12/2026;10"));
    expect(caixa.resposta.leitura?.opcoes).toMatchObject([{ tipo: "lancamentos" }]);
    const ofx = await mandar(arquivo("c.ofx"));
    expect(ofx.resposta.content).toContain("extrato do banco");
  });

  it("na dúvida, pergunta: só o que a pessoa pode cadastrar", async () => {
    const contatos = await mandar(arquivo("a.csv", "Nome;E-mail\nAna;a@exemplo.com"));
    expect(rotulos(contatos.resposta)).toEqual(["Importar como clientes", "Importar como fornecedores"]);
    h.can.mockImplementation((f) => f === "projetos");
    const estranha = await mandar(arquivo("b.csv", "Coluna A;Coluna B\n1;2"));
    expect(rotulos(estranha.resposta)).toEqual(["Importar projetos"]);
  });
});
