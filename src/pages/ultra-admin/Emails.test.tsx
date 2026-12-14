import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Emails from "./Emails";
import { indicadores, type Envio } from "./emailsLib";

const envio = (id: string, status: string): Envio => ({
  id,
  empresa_id: null,
  classe: "plataforma",
  tipo: "auth_recovery",
  destinatario: `${id}@exemplo.test`,
  assunto: `Assunto ${id}`,
  status,
  erro: null,
  resend_id: null,
  referencia_tipo: null,
  referencia_id: null,
  created_at: "2026-12-10T12:00:00Z",
  updated_at: "2026-12-10T12:00:00Z",
});

const dados = vi.hoisted(() => ({ envios: [] as unknown[] }));
vi.mock("./useEmails", () => ({
  useEnviosDeEmail: () => ({ data: { envios: dados.envios, cortado: false }, isLoading: false, error: null }),
  useSupressoesDeEmail: () => ({
    data: [{ email: "morto@exemplo.test", motivo: "bounce", detalhe: null, created_at: "2026-12-01T00:00:00Z" }],
    isLoading: false,
    error: null,
  }),
}));
vi.mock("./hooks", () => ({ useEmpresas: () => ({ data: [] }) }));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe("indicadores de e-mail", () => {
  it("taxa de entrega só considera quem teve resposta do provedor", () => {
    const ind = indicadores(
      ["entregue", "entregue", "reclamacao", "bounce", "enviado", "suprimido", "dry_run", "falhou"].map((s, i) =>
        envio(String(i), s)
      )
    );
    expect(ind).toMatchObject({ enviados: 5, comResposta: 4, taxaEntrega: 75, devolvidos: 1, falhas: 1 });
  });

  it("sem resposta não inventa taxa", () => {
    expect(indicadores([envio("a", "enviado")]).taxaEntrega).toBeNull();
  });
});

describe("Emails", () => {
  beforeEach(() => {
    dados.envios = [envio("ok", "entregue"), envio("ruim", "bounce")];
  });

  it("filtra por situação, abre o detalhe e lista os bloqueados", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Emails />
      </MemoryRouter>
    );
    expect(screen.getByText("50%")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /Com problema/ }));
    expect(screen.queryByText("Assunto ok")).not.toBeInTheDocument();
    await user.click(screen.getAllByText("Assunto ruim")[0]);
    expect(await screen.findByText("O corpo do e-mail não é guardado.")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("radio", { name: /Endereços bloqueados/ }));
    expect(screen.getAllByText("morto@exemplo.test")[0]).toBeInTheDocument();
  });
});
