import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

// Central de serviços e histórico (SPEC 177): só administrador liga ou pausa; falha aparece.

const h = vi.hoisted(() => ({
  admin: true,
  semAcesso: [] as unknown[],
  definir: vi.fn(async (_: unknown) => {}),
  historico: vi.fn((_: unknown) => {}),
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ isAdmin: h.admin, isImpersonating: false }) }));
vi.mock("@/pages/chat/hooks/useConfirmacoesSemAcesso", () => ({
  useConfirmacoesSemAcesso: () => ({ data: h.semAcesso }),
}));
vi.mock("@/hooks/useAgentesServicos", () => ({
  useAgentesServicos: () => ({
    data: [
      { servico: "cobranca", ativo: true, preparados: 2, com_falha: true, ultima_execucao: "2026-12-21T10:00:00Z" },
      { servico: "confirmacao_tecnica", ativo: false, preparados: 0, com_falha: false, ultima_execucao: null },
    ],
    isPending: false,
    error: null,
    refetch: vi.fn(),
  }),
  useDefinirServico: () => ({ mutateAsync: h.definir, isPending: false }),
  useAgentesHistorico: (f: unknown) => {
    h.historico(f);
    return { data: { pages: [[]] }, isPending: false, isError: false, hasNextPage: false };
  },
}));

import { SERVICOS } from "@/lib/servicosAgentes";
import { ServicosTab } from "./ServicosTab";
import { HistoricoTab } from "./HistoricoTab";

const montar = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("ServicosTab", () => {
  beforeEach(() => {
    h.admin = true;
    h.semAcesso = [];
    h.definir.mockClear();
  });

  it("mostra a falha e o serviço que nasce desligado", () => {
    montar(<ServicosTab />);
    expect(screen.getByText("Falhou na última vez")).toBeInTheDocument();
    expect(screen.getByText("Desligado")).toBeInTheDocument();
  });

  it("administrador liga o serviço", async () => {
    montar(<ServicosTab />);
    await userEvent.click(screen.getByRole("switch", { name: `${SERVICOS.confirmacao_tecnica.nome} ligado` }));
    expect(h.definir).toHaveBeenCalledWith({ servico: "confirmacao_tecnica", ativo: true });
  });

  it("o lembrete sai sozinho, mas cobrar atraso segue com aprovação", () => {
    expect(SERVICOS.lembrete_vencimento.autonomia).toBe("Automático");
    expect(SERVICOS.cobranca.autonomia).toBe("Com aprovação");
    montar(<ServicosTab />);
    expect(screen.getByText("Não cobra atraso nem escreve a fornecedor sem aprovação.")).toBeInTheDocument();
  });

  it("avisa quando há disciplina sem responsável com acesso", () => {
    h.semAcesso = [{ id: "1" }, { id: "2" }];
    montar(<ServicosTab />);
    expect(screen.getByRole("link", { name: "2 sem responsável com acesso" })).toBeInTheDocument();
  });

  it("quem não é administrador vê, mas não muda", () => {
    h.admin = false;
    montar(<ServicosTab />);
    for (const s of screen.getAllByRole("switch")) expect(s).toBeDisabled();
    expect(screen.getByText(/Só um administrador/)).toBeInTheDocument();
  });
});

describe("HistoricoTab", () => {
  it("começa sem filtro, para não esconder falha", () => {
    montar(<HistoricoTab />);
    expect(h.historico).toHaveBeenCalledWith({ servico: null, soFalhas: false });
  });
});
