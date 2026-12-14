import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Comunicacao from "./Comunicacao";
import { saudeDoEmail, type Envio } from "./emailsLib";

const estado = vi.hoisted(() => ({ erro: null as Error | null }));
vi.mock("./useEmails", () => ({
  useEnviosDeEmail: () => ({ data: estado.erro ? undefined : { envios: [] }, isLoading: false, error: estado.erro }),
  useSupressoesDeEmail: () => ({ data: [], error: null }),
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const tela = () =>
  render(
    <MemoryRouter>
      <Comunicacao />
    </MemoryRouter>
  );

describe("saudeDoEmail", () => {
  it("separa último envio, última entrega e problemas", () => {
    const e = (status: string, created_at: string, updated_at = created_at) =>
      ({ status, created_at, updated_at }) as Envio;
    expect(
      saudeDoEmail([
        e("entregue", "2026-12-10T10:00:00Z", "2026-12-10T10:05:00Z"),
        e("bounce", "2026-12-11T10:00:00Z"),
        e("suprimido", "2026-12-12T10:00:00Z"),
      ])
    ).toEqual({ ultimoEnvio: "2026-12-11T10:00:00Z", ultimaEntrega: "2026-12-10T10:05:00Z", comProblema: 1 });
  });
});

describe("Comunicacao", () => {
  it("mostra os contatos oficiais e diz quando não houve envio", () => {
    estado.erro = null;
    tela();
    expect(screen.getByText("+55 14 99878-1100")).toBeInTheDocument();
    expect(screen.getAllByText("Nenhum em 7 dias")).toHaveLength(2);
  });

  it("erro na consulta não vira zero", () => {
    estado.erro = new Error("x");
    tela();
    expect(screen.getAllByText("Indisponível")).toHaveLength(3);
  });
});
