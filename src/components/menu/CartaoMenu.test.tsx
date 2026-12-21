import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { CartaoMenu } from "./CartaoMenu";
import { guardarCartao, lerCartao, prazoEmTexto } from "./cartaoMenuLib";

const h = vi.hoisted(() => ({
  pode: new Set<string>(),
  ocultos: false,
  openSettings: vi.fn(),
  contas: vi.fn(),
  painel: vi.fn(),
  obras: vi.fn(),
  saldo: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/contexts/SettingsModalContext", () => ({ useSettingsModal: () => ({ openSettings: h.openSettings }) }));
vi.mock("@/contexts/ValoresOcultosContext", () => ({ useValoresOcultos: () => ({ ocultos: h.ocultos }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: (f: string) => h.pode.has(f) }) }));
vi.mock("@/hooks/usePendenciasObras", () => ({ usePendenciasObras: () => h.obras() }));
vi.mock("@/pages/financeiro/hooks/useContasCartoes", () => ({ useContasResumo: () => h.contas() }));
vi.mock("@/pages/inicio/hooks/usePainelGestao", () => ({ usePainelGestao: () => h.painel() }));
vi.mock("@/pages/obras/estimativa/useDescreverObra", () => ({ useSaldoDeTokens: () => h.saldo() }));

const montar = () =>
  render(
    <MemoryRouter>
      <CartaoMenu />
    </MemoryRouter>
  );

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  h.pode = new Set(["financeiro", "projetos", "obras_projeto"]);
  h.ocultos = false;
  h.saldo.mockReturnValue({ data: 2_150_000, isPending: false });
  h.contas.mockReturnValue({ data: [{ saldo_atual: 1000 }, { saldo_atual: 500.5 }], isPending: false });
  h.obras.mockReturnValue({ data: { total: 3 }, isPending: false });
  h.painel.mockReturnValue({
    data: {
      projetos: {
        prazos15Dias: [
          { dias: -2, disciplina: "Hidráulica", projeto: "A", projetoId: "p0" },
          { dias: 1, disciplina: "Estrutural", projeto: "Edifício Seed", projetoId: "p1" },
        ],
      },
    },
    isPending: false,
  });
});

describe("CartaoMenu", () => {
  it("padrão são os créditos, abre o uso, e só o cartão escolhido consulta", async () => {
    montar();
    expect(screen.getByRole("region", { name: "Créditos de IA" })).toHaveTextContent("430");
    expect(h.contas).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Ver uso" }));
    expect(h.openSettings).toHaveBeenCalledWith("uso");
  });

  it("troca para o saldo em caixa e lembra a escolha", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: "Escolher o que aparece aqui" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Saldo em caixa" }));
    expect(screen.getByRole("region", { name: "Saldo em caixa" })).toHaveTextContent(/1\.500,50.*2 contas/);
    expect(lerCartao("u1")).toBe("caixa");
  });

  it("valores ocultos escondem o saldo", () => {
    h.ocultos = true;
    guardarCartao("u1", "caixa");
    montar();
    expect(screen.getByRole("region")).toHaveTextContent("R$ ••••");
    expect(screen.getByRole("region")).not.toHaveTextContent("1.500");
  });

  it("sem permissão a opção some e o que estava escolhido volta ao padrão", async () => {
    guardarCartao("u1", "caixa");
    h.pode = new Set();
    montar();
    expect(screen.getByRole("region", { name: "Créditos de IA" })).toBeInTheDocument();
    expect(h.contas).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Escolher o que aparece aqui" }));
    expect(await screen.findAllByRole("menuitemradio")).toHaveLength(2);
  });

  it("próxima entrega ignora a vencida; pendências de obra; não mostrar", () => {
    guardarCartao("u1", "entrega");
    const a = montar();
    expect(screen.getByRole("region")).toHaveTextContent(/Estrutural.*Edifício Seed.*Vence amanhã/);
    a.unmount();
    guardarCartao("u1", "obras");
    const b = montar();
    expect(screen.getByRole("region")).toHaveTextContent("3Arquivos para revisar");
    b.unmount();
    guardarCartao("u1", "nenhum");
    montar();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar cartão" })).toBeInTheDocument();
  });

  it("prazo em texto", () => {
    expect([0, 1, 4].map(prazoEmTexto)).toEqual(["Vence hoje", "Vence amanhã", "Vence em 4 dias"]);
  });
});
