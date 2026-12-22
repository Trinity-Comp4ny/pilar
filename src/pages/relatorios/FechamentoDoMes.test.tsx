import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FechamentoDoMes } from "./FechamentoDoMes";

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  insert: vi.fn(),
  versoes: [] as unknown[],
  edita: true,
  pdf: vi.fn(),
  xlsx: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => h.edita }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: h.rpc,
    from: () => ({
      insert: h.insert,
      select: () => ({ eq: () => ({ order: async () => ({ data: h.versoes, error: null }) }) }),
    }),
  },
}));
vi.mock("./fechamento", async (original) => ({
  ...(await original<typeof import("./fechamento")>()),
  exportarPdf: h.pdf,
  exportarExcel: h.xlsx,
}));

const DADOS = {
  mes: "2026-11-01",
  ate: "2026-11-30",
  em_andamento: false,
  contas: [{ nome: "Itaú", situacao: "ausente", falta_de: null, falta_ate: null, a_conferir: 0 }],
  receitas: 1000,
  despesas: 1400,
  receitas_anterior: 0,
  despesas_anterior: 0,
  entrou: 10,
  saiu: 5,
  sem_categoria: 0,
  sem_conta: 0,
  receber_vencido: { qtd: 0, valor: 0 },
  pagar_vencido: { qtd: 0, valor: 0 },
};
const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FechamentoDoMes />
    </QueryClientProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.edita = true;
  h.versoes = [];
  h.rpc.mockResolvedValue({ data: DADOS, error: null });
  h.insert.mockResolvedValue({ error: null });
});

describe("FechamentoDoMes", () => {
  it("mostra resultado, extrato por conta e ressalvas", async () => {
    abrir();
    expect(await screen.findByText("1 ressalva")).toBeInTheDocument();
    expect(screen.getByText("R$ -400")).toBeInTheDocument();
    expect(screen.getByText("Sem extrato no período")).toBeInTheDocument();
    expect(screen.getByText("Itaú: sem extrato no período.")).toBeInTheDocument();
  });

  it("gera versão com comentário; se falhar, o texto continua lá", async () => {
    h.insert.mockResolvedValueOnce({ error: { message: "x" } });
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Gerar relatório" }));
    const campo = screen.getByLabelText("Comentário (opcional)");
    fireEvent.change(campo, { target: { value: " Ok " } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar com ressalvas" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(campo).toHaveValue(" Ok ");
    fireEvent.click(screen.getByRole("button", { name: "Gerar com ressalvas" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(h.insert).toHaveBeenLastCalledWith({ mes: "2026-11-01", comentario: "Ok" });
  });

  it("exporta a versão guardada e avisa quando o arquivo falha", async () => {
    const f = {
      id: "f1",
      mes: "2026-11-01",
      versao: 1,
      dados: DADOS,
      comentario: "Nota",
      gerado_em: "2026-12-01T12:05:00Z",
      gerado_por_nome: "Ana",
    };
    h.versoes = [f];
    h.pdf.mockRejectedValueOnce(new Error("x"));
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Exportar versão 1 em PDF" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Exportar versão 1 em Excel" }));
    await waitFor(() => expect(h.xlsx).toHaveBeenCalledWith(f));
  });

  it("sem ressalva, sem permissão e com erro de leitura", async () => {
    h.edita = false;
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "x" } }).mockResolvedValue({
      data: { ...DADOS, contas: [{ ...DADOS.contas[0], situacao: "completo", a_conferir: 0 }] },
      error: null,
    });
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Sem ressalvas")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gerar relatório" })).not.toBeInTheDocument();
  });
});
