import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { EVENTO_ABRIR_AGENTE } from "@/lib/agenteAjudaEvento";
import Ajuda from "./index";

vi.mock("@/lib/ajudaLacunas", () => ({ registrarPerguntaSemResposta: vi.fn() }));
vi.mock("@/components/FeedbackDialog", () => ({
  FeedbackDialog: ({ open }: { open: boolean }) => (open ? <div data-testid="feedback-aberto" /> : null),
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

function abrir(rota = "/ajuda") {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Ajuda />
    </MemoryRouter>
  );
  return userEvent.setup();
}

describe("Central de ajuda (SPEC 154)", () => {
  it("mostra um bloco por assunto, com os artigos dele", () => {
    abrir();
    expect(screen.getByText("Leads, propostas e clientes")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Criar um lead/ })).toHaveAttribute("href", "/ajuda/criar-lead");
  });

  it("busca sem acento acha a proposta", async () => {
    const user = abrir();
    await user.type(screen.getByLabelText("Buscar na ajuda"), "orcamento");
    expect(screen.getByRole("link", { name: /Criar e enviar uma proposta/ })).toBeInTheDocument();
    expect(screen.queryByText("Leads, propostas e clientes")).not.toBeInTheDocument();
  });

  it("busca sem resultado oferece feedback", async () => {
    const user = abrir();
    await user.type(screen.getByLabelText("Buscar na ajuda"), "zzzz");
    await user.click(screen.getByRole("button", { name: "Enviar feedback" }));
    expect(screen.getByTestId("feedback-aberto")).toBeInTheDocument();
  });

  it("o chat de dúvidas abre de dentro da ajuda", async () => {
    const abriu = vi.fn();
    window.addEventListener(EVENTO_ABRIR_AGENTE, abriu);
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Perguntar no chat" }));
    expect(abriu).toHaveBeenCalled();
    window.removeEventListener(EVENTO_ABRIR_AGENTE, abriu);
  });

  it("vindo do ? de uma tela, mostra os artigos dela primeiro", () => {
    abrir("/ajuda?tela=%2Fgestao%2Fleads");
    expect(screen.getByText("Desta tela")).toBeInTheDocument();
  });
});
