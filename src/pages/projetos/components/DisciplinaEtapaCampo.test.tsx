import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ update: vi.fn(), erro: null as null | Error, toast: { error: vi.fn() } }));
const irmas = [
  { id: "a", nome: "Metálica", ordem_etapa: 1 },
  { id: "b", nome: "Elétrica", ordem_etapa: 2 },
];
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: (colunas: string) => ({
        eq: () =>
          colunas === "projeto_id"
            ? { maybeSingle: async () => ({ data: { projeto_id: "p" }, error: null }) }
            : Promise.resolve({ data: irmas, error: null }),
      }),
      update: (valores: unknown) => ({
        eq: async () => {
          h.update(valores);
          return { error: h.erro };
        },
      }),
    }),
  },
}));

Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;

import { DisciplinaEtapaCampo } from "./DisciplinaEtapaCampo";

async function escolher(opcao: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DisciplinaEtapaCampo disciplinaId="b" />
    </QueryClientProvider>
  );
  const combo = await screen.findByRole("combobox", { name: "Etapa" });
  expect(screen.getByText("Depende de: Metálica. Libera: nada.")).toBeInTheDocument();
  fireEvent.keyDown(combo, { key: "Enter" });
  fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: opcao }));
}

describe("DisciplinaEtapaCampo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.erro = null;
  });

  it("grava a etapa e marca como ajuste do projeto", async () => {
    await escolher("Etapa 1 · junto com Metálica");
    await waitFor(() =>
      expect(h.update).toHaveBeenCalledWith(expect.objectContaining({ ordem_etapa: 1, etapa_manual: true }))
    );
  });

  it("sem etapa grava nulo e o erro avisa", async () => {
    h.erro = new Error("RLS");
    await escolher("Sem etapa (corre em paralelo)");
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.update).toHaveBeenCalledWith(expect.objectContaining({ ordem_etapa: null }));
  });
});
