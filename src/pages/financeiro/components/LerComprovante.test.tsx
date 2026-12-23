import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Despesa preenchida pelo arquivo anexado (SPEC 196). */

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } },
}));
const comprimir = vi.fn();
vi.mock("@/lib/comprimirFoto", () => ({ comprimirFoto: (...a: unknown[]) => comprimir(...a) }));
const erroToast = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (...a: unknown[]) => erroToast(...a) } }));

import { LerComprovante } from "./LerComprovante";

const lido = (extra: object = {}) => ({
  valor: 780,
  data: "2026-12-20",
  descricao: "Cimento e areia",
  fornecedor_id: "f1",
  fornecedor_nome: "Ferro e Cia",
  forma_pagamento: "PIX",
  pago: true,
  nota_fiscal: null,
  categoria_id: "c1",
  ...extra,
});
const foto = () => new File(["x"], "nota.jpg", { type: "image/jpeg" });
const pedir = (nome = "Preencher com IA") => fireEvent.click(screen.getByRole("button", { name: nome }));

function montar({
  criarFornecedor,
  arquivo = foto(),
}: { criarFornecedor?: (n: string) => Promise<string>; arquivo?: File } = {}) {
  const onLido = vi.fn();
  const onFornecedorCriado = vi.fn();
  const client = new QueryClient();
  const tela = (a: File) => (
    <QueryClientProvider client={client}>
      <LerComprovante
        arquivo={a}
        onLido={onLido}
        criarFornecedor={criarFornecedor}
        onFornecedorCriado={onFornecedorCriado}
      />
    </QueryClientProvider>
  );
  const { rerender, unmount } = render(tela(arquivo));
  return { onLido, onFornecedorCriado, unmount, anexarOutro: (a: File) => rerender(tela(a)) };
}

describe("LerComprovante", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    comprimir.mockResolvedValue(new Blob(["foto"], { type: "image/jpeg" }));
  });

  it("manda a foto reduzida e entrega os campos lidos para conferir", async () => {
    invoke.mockResolvedValue({ data: { lido: lido() }, error: null });
    const { onLido } = montar();
    pedir();
    expect(await screen.findByText("Campos preenchidos pelo anexo. Confira antes de salvar.")).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith("comprovante-ler", {
      body: { mime_type: "image/jpeg", arquivo_base64: btoa("foto") },
    });
    expect(onLido).toHaveBeenCalledWith(lido(), expect.any(File));
    expect(screen.queryByText(/Não deu para ler/)).not.toBeInTheDocument();
    expect(screen.queryByText(/sem cadastro/)).not.toBeInTheDocument();
  });

  it("PDF vai como está", async () => {
    invoke.mockResolvedValue({ data: { lido: lido() }, error: null });
    montar({ arquivo: new File(["pdf"], "boleto.pdf", { type: "application/pdf" }) });
    pedir();
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(comprimir).not.toHaveBeenCalled();
    expect(invoke.mock.calls[0][1].body.mime_type).toBe("application/pdf");
  });

  it("diz o que não deu para ler", async () => {
    invoke.mockResolvedValue({
      data: {
        lido: lido({
          valor: null,
          data: null,
          descricao: null,
          categoria_id: null,
          fornecedor_id: null,
          fornecedor_nome: null,
        }),
      },
      error: null,
    });
    montar();
    pedir();
    expect(
      await screen.findByText("Não deu para ler: valor, data, descrição, categoria, fornecedor.")
    ).toBeInTheDocument();
  });

  it("fornecedor sem cadastro nasce num toque e fica escolhido", async () => {
    invoke.mockResolvedValue({
      data: { lido: lido({ fornecedor_id: null, fornecedor_nome: "Casa das Tintas" }) },
      error: null,
    });
    const criar = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue("f9");
    const { onFornecedorCriado } = montar({ criarFornecedor: criar });
    pedir();
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar e usar" }));
    await waitFor(() => expect(erroToast).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar e usar" }));
    await waitFor(() => expect(onFornecedorCriado).toHaveBeenCalledWith("f9"));
    expect(criar).toHaveBeenCalledWith("Casa das Tintas");
    expect(screen.queryByText("Casa das Tintas")).not.toBeInTheDocument();
  });

  it("quem não pode cadastrar só vê o nome lido", async () => {
    invoke.mockResolvedValue({
      data: { lido: lido({ fornecedor_id: null, fornecedor_nome: "Casa das Tintas" }) },
      error: null,
    });
    montar();
    pedir();
    expect(await screen.findByText("Casa das Tintas")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cadastrar e usar" })).not.toBeInTheDocument();
  });

  it("explica cada falha sem mexer no formulário", async () => {
    const { onLido, anexarOutro } = montar();
    invoke.mockResolvedValueOnce({ data: { lido: null }, error: null });
    pedir();
    expect(await screen.findByText(/Não parece um comprovante/)).toBeInTheDocument();

    invoke.mockResolvedValueOnce({
      data: null,
      error: { context: new Response(JSON.stringify({ error: "Créditos de IA esgotados" }), { status: 402 }) },
    });
    pedir("Tentar de novo");
    expect(await screen.findByText("Créditos de IA esgotados")).toBeInTheDocument();

    comprimir.mockRejectedValueOnce(new Error("bitmap"));
    anexarOutro(new File(["x"], "a.heic", { type: "image/heic" }));
    pedir();
    expect(await screen.findByText(/Não deu para abrir esse arquivo/)).toBeInTheDocument();

    const grande = new File(["x"], "g.pdf", { type: "application/pdf" });
    Object.defineProperty(grande, "size", { value: 7 * 1024 * 1024 });
    anexarOutro(grande);
    pedir();
    expect(await screen.findByText(/O limite é 6 MB/)).toBeInTheDocument();
    expect(onLido).not.toHaveBeenCalled();
  });

  it("não gasta crédito sem pedido, e lido não oferece ler de novo o mesmo arquivo", async () => {
    invoke.mockResolvedValue({ data: { lido: lido() }, error: null });
    const { anexarOutro } = montar();
    expect(invoke).not.toHaveBeenCalled();
    pedir();
    await screen.findByText(/Campos preenchidos/);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    anexarOutro(foto());
    expect(screen.getByRole("button", { name: "Preencher com IA" })).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("anexo tirado durante a leitura não preenche mais nada", async () => {
    let responder: (v: unknown) => void = () => undefined;
    invoke.mockReturnValue(new Promise((r) => (responder = r)));
    const { onLido, unmount } = montar();
    pedir();
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    unmount();
    responder({ data: { lido: lido() }, error: null });
    await new Promise((r) => setTimeout(r, 20));
    expect(onLido).not.toHaveBeenCalled();
  });
});
