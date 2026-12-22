import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { clicarAcao } from "@/test/acoesLinha";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import { useSituacaoCampo } from "@/pages/obras/hooks/useSituacaoCampo";
import { ListaObras } from "./ListaObras";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }),
}));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));
const abrirCard = vi.fn();
vi.mock("@/components/motion/cardVoador", () => ({ useAbrirCard: () => abrirCard }));

const obra = (x: Partial<ObraResumo>) =>
  ({
    status: "em_andamento",
    avanco: 33,
    projeto: null,
    responsavel: null,
    data_fim_prevista: null,
    ...x,
  }) as ObraResumo;
const OBRAS = [
  obra({
    id: "o1",
    nome: "Horizonte",
    cidade: "Marília",
    projeto: { id: "p1", nome: "Projeto H" },
    responsavel: { id: "r1", nome: "Thiago Alves" },
    data_fim_prevista: "2020-01-10",
  }),
  obra({ id: "o2", nome: "Jardins", status: "planejada", avanco: 0 }),
];
const mudar = vi.fn();

function Tela({ podeEditar = true }) {
  const { data: campo } = useSituacaoCampo();
  return (
    <ListaObras
      obras={OBRAS}
      podeEditar={podeEditar}
      onMudarStatus={mudar}
      custos={new Map([["o1", { previsto: 100, realizado: 60 }]])}
      campo={campo}
    />
  );
}
const abrir = (props = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Tela {...props} />
      </MemoryRouter>
    </QueryClientProvider>
  );
const linha = (nome: string) => screen.getAllByRole("row").find((r) => within(r).queryByText(nome))!;

beforeEach(() => {
  vi.clearAllMocks();
  supabaseFake.reset();
  supabaseFake.respond("obras", "select", {
    data: [
      {
        id: "o1",
        obra_frente: [
          { nome: "Estrutura", nivel: "fase", ordem: 1, data_inicio: "2026-01-01", data_fim: "2099-01-01" },
        ],
        obra_rdo: [{ created_at: new Date().toISOString() }],
        obra_registro: [],
      },
    ],
  });
});

describe("ListaObras", () => {
  it("compara físico e gasto, e traz fase e último registro do canteiro", async () => {
    abrir();
    await waitFor(() => expect(screen.getByText("Estrutura")).toBeInTheDocument());
    const h = within(linha("Horizonte"));
    expect(h.getByRole("progressbar", { name: "físico" })).toHaveAttribute("aria-valuenow", "33");
    expect(h.getByRole("progressbar", { name: "gasto" })).toHaveAttribute("aria-valuenow", "60");
    expect(h.getByText("27 pontos acima do avanço")).toBeInTheDocument();
    expect(h.getByText("R$ 60 de R$ 100")).toBeInTheDocument();
    expect(h.getByText("· diário")).toBeInTheDocument();
    expect(h.getByTitle(/^Atrasada há \d+ dias$/)).toBeInTheDocument();
  });

  it("sem orçado nem registro, diz que não há em vez de mostrar zero", () => {
    abrir();
    const j = within(linha("Jardins"));
    expect(j.queryByRole("progressbar", { name: "gasto" })).not.toBeInTheDocument();
    expect(j.getByText("Sem orçado")).toBeInTheDocument();
    expect(j.getByText("Nenhum registro")).toBeInTheDocument();
    expect(j.getByText("Sem projeto")).toBeInTheDocument();
  });

  it("linha abre a obra; o menu muda o status só para quem edita", async () => {
    const user = userEvent.setup();
    const { unmount } = abrir();
    await user.click(screen.getByText("Jardins"));
    expect(abrirCard).toHaveBeenCalledWith("/obras/o2", "o2", "Jardins");
    await clicarAcao(user, linha("Jardins"), "Mover para Concluída");
    expect(mudar).toHaveBeenCalledWith(expect.objectContaining({ id: "o2" }), "concluida");
    unmount();
    abrir({ podeEditar: false });
    await user.click(within(linha("Jardins")).getByRole("button", { name: /Jardins/ }));
    expect(await screen.findByRole("menuitem", { name: "Abrir obra" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Mover para/ })).not.toBeInTheDocument();
  });
});
