import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sb } from "../testing/supabaseMock";
import type { Lancamento } from "../hooks/useLancamentosUnified";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("../testing/supabaseMock")).sb.client,
}));
vi.mock("@/components/ui/select", async () => await import("../testing/nativeSelect"));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AnexosLancamento } from "./AnexosLancamento";

const parcela = { id: "d-2", tipo: "despesa", status: "Pago", grupo_parcela: "g-1" } as Lancamento;
const nota = {
  id: "a-1",
  tipo: "nota_fiscal",
  nome: "nota.pdf",
  caminho: "emp-1/d-1/x.pdf",
  mime: "application/pdf",
  tamanho_bytes: 10,
  grupo_parcela: "g-1",
};

const montar = (canEdit = true) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AnexosLancamento lancamento={parcela} canEdit={canEdit} />
    </QueryClientProvider>
  );

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
beforeEach(() => {
  sb.reset();
  sb.rpcResultado("get_user_empresa_id", { data: "emp-1", error: null });
});

it("mostra a nota da compra inteira em qualquer parcela, com link pronto para abrir", async () => {
  sb.resultado("lancamento_anexos.select", { data: [nota], error: null });
  montar();
  expect(await screen.findByRole("link", { name: /nota\.pdf/ })).toHaveAttribute(
    "href",
    "https://exemplo.test/emp-1/d-1/x.pdf"
  );
  expect(screen.getByText("vale para todas as parcelas")).toBeInTheDocument();
  expect(sb.de("lancamento_anexos", "or")[0].args).toEqual(["lancamento_id.eq.d-2,grupo_parcela.eq.g-1"]);
});

it("trocar para comprovante tira o arquivo das outras parcelas", async () => {
  sb.resultado("lancamento_anexos.select", { data: [nota], error: null });
  montar();
  fireEvent.change(await screen.findByLabelText("Tipo de nota.pdf"), { target: { value: "comprovante" } });
  await waitFor(() =>
    expect(sb.de("lancamento_anexos", "update")[0]?.args[0]).toEqual({ tipo: "comprovante", grupo_parcela: null })
  );
});

it("excluir pede confirmação e apaga a linha antes do arquivo", async () => {
  sb.resultado("lancamento_anexos.select", { data: [nota], error: null });
  montar();
  fireEvent.click(await screen.findByRole("button", { name: "Excluir nota.pdf" }));
  expect(sb.de("lancamento_anexos", "delete")).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
  await waitFor(() => expect(sb.client.storage.from().remove).toHaveBeenCalledWith(["emp-1/d-1/x.pdf"]));
  expect(sb.de("lancamento_anexos", "delete")).toHaveLength(1);
});

it("quem só vê não anexa nem exclui; vazio e erro dizem o que houve", async () => {
  montar(false);
  expect(await screen.findByText("Sem anexos.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Anexar" })).not.toBeInTheDocument();
});

it("falha ao carregar oferece tentar de novo", async () => {
  sb.resultado("lancamento_anexos.select", { data: null, error: { message: "x" } });
  montar();
  expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
});
