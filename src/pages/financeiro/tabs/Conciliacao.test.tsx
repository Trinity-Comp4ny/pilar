import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Conciliacao from "./Conciliacao";

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  contas: [] as { id: string; nome: string }[],
  toast: { error: vi.fn(), success: vi.fn() },
  pdf: vi.fn(),
  ia: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" }, profile: { empresa_id: "e" } }) }));
vi.mock("@/lib/pdfText", () => ({ extrairTextoPdf: h.pdf }));
vi.mock("../hooks/useImportFinanceiro", () => ({ useImportFinanceiro: () => ({ extrairTextoIA: h.ia }) }));
vi.mock("../hooks/useLancamentosFiltersData", () => ({
  useLancamentosFiltersData: () => ({
    categorias: [{ id: "cat", nome: "Tarifas", tipo: "despesa" }],
    projetos: [{ id: "p1", nome: "Horizonte" }],
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: h.rpc,
    from: () => ({ select: () => ({ is: () => ({ order: async () => ({ data: h.contas, error: null }) }) }) }),
  },
}));

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

const c = (id: string, tipo: string, descricao: string, distancia: number) => ({
  id,
  tipo,
  descricao,
  distancia,
  data: "2026-11-20",
  em_aberto: true,
  projeto: null,
  contraparte: null,
});
const m = (id: string, descricao: string, valor: number, extra = {}) => ({
  id,
  data: "2026-11-21",
  descricao,
  valor,
  situacao: "aberta",
  motivo: null,
  criou_alvo: false,
  decidido_em: null,
  decidido_por: null,
  alvo: null,
  candidatos: [],
  ...extra,
});
const decidida = { decidido_em: "2026-11-22T12:00:00Z", decidido_por: "Dev Local" };
const FILA = [
  m("m1", "PIX HORIZONTE", 53333, {
    candidatos: [c("r3", "receita", "Parcela 3", 20), c("r4", "receita", "Parcela 4", 10)],
  }),
  m("m2", "ALUGUEL ESCRITORIO", -5200, { candidatos: [c("d1", "despesa", "Aluguel", 1)] }),
  m("m3", "PIX LUMINA", 800, { candidatos: [c("r9", "receita", "Parcela 1", 0)] }),
  m("m4", "TARIFA CESTA", -89),
  m("m5", "POSTO", -260, {
    ...decidida,
    situacao: "conciliada",
    criou_alvo: true,
    alvo: { tipo: "despesa", id: "x", descricao: "Combustível", projeto: null, excluido: false },
  }),
  m("m6", "RESGATE", 10, { ...decidida, situacao: "ignorada", motivo: "Aplicação" }),
];

let respostas: Record<string, { data?: unknown; error: unknown }>;
beforeEach(() => {
  vi.clearAllMocks();
  h.contas = [
    { id: "c1", nome: "Bradesco" },
    { id: "c2", nome: "Reserva" },
  ];
  respostas = { extrato_fila: { data: FILA, error: null } };
  h.rpc.mockImplementation(async (nome: string) => respostas[nome] ?? { data: null, error: null });
});

const irCarteira = vi.fn();
function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <Conciliacao onIrParaCarteira={irCarteira} />
      </QueryClientProvider>
    </MemoryRouter>
  );
  return userEvent.setup();
}
const chamada = (nome: string) => h.rpc.mock.calls.find((x) => x[0] === nome)?.[1];
const linhaDe = (texto: string) => screen.getByText(texto).closest("tr") as HTMLElement;

describe("Conciliacao", () => {
  it("sem conta cadastrada, aponta a Carteira", async () => {
    h.contas = [];
    const user = montar();
    await user.click(await screen.findByRole("button", { name: "Ir para a Carteira" }));
    expect(irCarteira).toHaveBeenCalled();
  });

  it("revisa em lote só os pares claros, com os totais, e grava os que ficaram marcados", async () => {
    const user = montar();
    await user.click(await screen.findByRole("button", { name: "Revisar 2 em lote" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).queryByText("PIX HORIZONTE")).toBeNull();
    expect(within(dialogo).getByText(/Entram R\$\s800,00 · Saem R\$\s5\.200,00/)).toBeInTheDocument();
    await user.click(within(dialogo).getByRole("checkbox", { name: "Incluir PIX LUMINA" }));
    await user.click(within(dialogo).getByRole("button", { name: "Aprovar 1" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(chamada("extrato_conciliar")).toEqual({ p_pares: [{ movimento: "m2", tipo: "despesa", alvo: "d1" }] });
    expect(h.toast.success).toHaveBeenCalledWith("1 movimentação conciliada");
  });

  it("tocar na linha abre a conferência, como no cartão do celular", async () => {
    const user = montar();
    await user.click(await screen.findByText("PIX HORIZONTE"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("valores iguais só conciliam depois da escolha", async () => {
    const user = montar();
    await user.click(
      within((await screen.findByText("PIX HORIZONTE")).closest("tr") as HTMLElement).getByRole("button")
    );
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByRole("button", { name: "Conciliar" })).toBeDisabled();
    await user.click(within(dialogo).getByRole("radio", { name: /Parcela 4/ }));
    await user.click(within(dialogo).getByRole("button", { name: "Conciliar" }));
    await waitFor(() =>
      expect(chamada("extrato_conciliar")).toEqual({ p_pares: [{ movimento: "m1", tipo: "receita", alvo: "r4" }] })
    );
  });

  it("falha ao conciliar avisa e mantém a escolha aberta", async () => {
    respostas.extrato_conciliar = {
      error: { code: "55000", message: 'o lançamento escolhido para "X" não corresponde mais ao extrato' },
    };
    const user = montar();
    await screen.findByText("ALUGUEL ESCRITORIO");
    await user.click(within(linhaDe("ALUGUEL ESCRITORIO")).getByRole("button", { name: "Conferir" }));
    await user.click(await screen.findByRole("button", { name: "Conciliar" }));
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledWith("Não foi possível conciliar", {
        description: expect.stringContaining("Nada foi gravado"),
      })
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("nenhum dos sugeridos: um Pix paga duas parcelas e parte da segunda fica em aberto", async () => {
    const lanc = (id: string, valor: number, data: string) => ({
      tipo: "receita",
      id,
      descricao: `Parcela ${id}`,
      valor,
      data,
      em_aberto: true,
      projeto: null,
      contraparte: null,
    });
    const banco = 53333;
    respostas.extrato_buscar_lancamentos = {
      data: [lanc("x1", banco - 100, "2026-10-01"), lanc("x2", 300, "2026-11-01")],
      error: null,
    };
    const user = montar();
    await user.click(await screen.findByText("PIX HORIZONTE"));
    await user.click(await screen.findByRole("button", { name: "Nenhum destes" }));
    const conciliar = await screen.findByRole("button", { name: "Conciliar" });
    expect(conciliar).toBeDisabled();
    await user.click(await screen.findByRole("checkbox", { name: /Parcela x1/ }));
    await user.click(screen.getByRole("checkbox", { name: /Parcela x2/ }));
    expect(screen.getByRole("radio", { name: "Fica em aberto" })).toBeChecked();
    await user.click(conciliar);
    await waitFor(() =>
      expect(chamada("extrato_conciliar_varios")).toEqual({
        p_movimento: "m1",
        p_itens: [
          { alvo: "x1", principal: banco - 100, juros: 0, desconto: 0 },
          { alvo: "x2", principal: 100, juros: 0, desconto: 0 },
        ],
      })
    );
  });

  it("sem par: lança com a sugestão conferida ou deixa de fora com motivo", async () => {
    const user = montar();
    await user.click(await screen.findByRole("radio", { name: "Sem par 1" }));
    await user.click(screen.getByRole("button", { name: "Resolver" }));
    expect(await screen.findByLabelText("Descrição")).toHaveValue("Tarifa bancária");
    await user.click(screen.getByRole("button", { name: "Lançar despesa" }));
    await waitFor(() =>
      expect(chamada("extrato_lancar")).toEqual({
        p_movimento: "m4",
        p_descricao: "Tarifa bancária",
        p_categoria: "cat",
      })
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Resolver" }));
    await user.click(await screen.findByRole("radio", { name: "Deixar de fora" }));
    expect(screen.getByRole("button", { name: "Deixar de fora" })).toBeDisabled();
    await user.type(screen.getByLabelText("Motivo"), "Conta pessoal");
    await user.click(screen.getByRole("button", { name: "Deixar de fora" }));
    await waitFor(() => expect(chamada("extrato_ignorar")).toEqual({ p_movimento: "m4", p_motivo: "Conta pessoal" }));
  });

  it("mostra o que foi decidido, por quem, e desfaz avisando o efeito", async () => {
    const user = montar();
    await user.click(await screen.findByRole("radio", { name: "Conciliadas" }));
    expect(screen.getByText("criado a partir do extrato · Dev Local, 22/11/2026")).toBeInTheDocument();
    expect(screen.getByText("Aplicação")).toBeInTheDocument();
    await user.click(within(linhaDe("POSTO")).getByRole("button", { name: "Desfazer" }));
    const dialogo = await screen.findByRole("alertdialog");
    expect(dialogo).toHaveTextContent("o lançamento criado a partir dela é excluído");
    await user.click(within(dialogo).getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(chamada("extrato_desfazer")).toEqual({ p_movimento: "m5" }));
  });

  it("importa o extrato e diz o que era novo e o que já estava", async () => {
    respostas.extrato_importar = { data: [{ novas: 1, repetidas: 6, ja_importado_em: null }], error: null };
    const user = montar();
    await screen.findByText("PIX HORIZONTE");
    const csv = new File(["Data;Histórico;Valor\n21/11/2026;PIX;10,00\n"], "nov.csv");
    await user.upload(screen.getByLabelText("Arquivo do extrato"), csv);
    expect(await screen.findByText("nov.csv: 1 movimentação nova. 6 já estavam aqui.")).toBeInTheDocument();
    expect(chamada("extrato_importar")).toMatchObject({
      p_conta: "c1",
      p_arquivo: "nov.csv",
      p_linhas: [{ data: "2026-11-21", descricao: "PIX", valor: 10 }],
    });

    respostas.extrato_importar = {
      data: [{ novas: 0, repetidas: 1, ja_importado_em: "2026-11-24T12:00:00Z" }],
      error: null,
    };
    await user.upload(screen.getByLabelText("Arquivo do extrato"), csv);
    expect(await screen.findByText(/já tinha entrado em .* Nada foi repetido\./)).toBeInTheDocument();
  });

  it("PDF passa pela leitura de texto; PDF imagem explica o que fazer", async () => {
    respostas.extrato_importar = { data: [{ novas: 1, repetidas: 0, ja_importado_em: null }], error: null };
    h.pdf.mockResolvedValue("texto");
    h.ia.mockResolvedValue({
      avisos: [],
      itens: [{ data: "2026-11-21", descricao: "TARIFA", valor: 89, tipo: "despesa" }],
    });
    const user = montar();
    await screen.findByText("PIX HORIZONTE");
    await user.upload(screen.getByLabelText("Arquivo do extrato"), new File(["x"], "nov.pdf"));
    expect(await screen.findByText("nov.pdf: 1 movimentação nova.")).toBeInTheDocument();
    expect(chamada("extrato_importar").p_linhas[0].valor).toBe(-89);

    h.pdf.mockResolvedValue(" ");
    await user.upload(screen.getByLabelText("Arquivo do extrato"), new File(["y"], "foto.pdf"));
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledWith("Não foi possível ler o extrato", {
        description: expect.stringContaining("OFX ou CSV"),
      })
    );
  });
});
