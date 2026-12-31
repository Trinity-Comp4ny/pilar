import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

/** Menu do Início: visões, contagem do que há para resolver e atalhos da pessoa. */

const h = vi.hoisted(() => ({
  can: new Set<string>(),
  itens: [] as unknown[],
  recentes: [] as unknown[],
  favoritos: [] as { tipo: string; id: string; label: string; rota: string; ts: number }[],
  alternar: vi.fn(),
}));

vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: (f: string) => h.can.has(f) }) }));
vi.mock("@/pages/inicio/hoje/useParaResolver", () => ({
  useParaResolver: () => ({ itens: h.itens, visivel: true }),
}));
vi.mock("@/hooks/useRecentes", () => ({ useRecentes: () => ({ recentes: h.recentes }) }));
vi.mock("@/hooks/useRecentItems", () => ({
  useRecentItems: () => ({
    favoritos: () => h.favoritos,
    toggleFavorito: h.alternar,
    isFavorito: (i: { tipo: string; id: string }) => h.favoritos.some((f) => f.tipo === i.tipo && f.id === i.id),
  }),
}));

import { PainelInicio } from "./PainelInicio";

const montar = (rota = "/inicio") => {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <PainelInicio />
    </MemoryRouter>
  );
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  h.can = new Set(["ai_chat", "meu_trabalho"]);
  h.itens = [];
  h.recentes = [];
  h.favoritos = [];
});

describe("PainelInicio", () => {
  it("marca a visão aberta e conta o que há para resolver", () => {
    h.itens = [1, 2, 3];
    montar("/inicio?aba=empresa");
    expect(screen.getByRole("link", { name: "Empresa" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /^Hoje\s*3$/ })).not.toHaveAttribute("aria-current");
  });

  it("sem permissão não mostra agenda nem o que a Pilar fez", () => {
    h.can = new Set();
    montar();
    expect(screen.queryByRole("link", { name: "Minha agenda" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Feito pela Pilar" })).not.toBeInTheDocument();
  });

  it("abertos há pouco só traz registro, sem repetir o fixado, e fixa", async () => {
    h.favoritos = [{ tipo: "projeto", id: "p1", label: "Fixado", rota: "/projetos/p1", ts: 1 }];
    h.recentes = [
      { tipo: "projeto", rota: "/projetos/p1", label: "Fixado", ts: 3 },
      { tipo: "obra", rota: "/obras/o1", label: "Galpão", ts: 2 },
      { tipo: "pagina", rota: "/gestao/leads", label: "Leads", ts: 1 },
    ];
    const user = montar();
    expect(screen.getAllByRole("link", { name: "Fixado" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Leads" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fixar Galpão" }));
    expect(h.alternar).toHaveBeenCalledWith({ tipo: "obra", id: "o1", label: "Galpão", rota: "/obras/o1" });
  });
});
