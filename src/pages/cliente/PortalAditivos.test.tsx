import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortalAditivos } from "./PortalAditivos";
import type { AditivoPortal } from "./usePortalAditivos";
import { PendenciasCard } from "@/pages/portal/PendenciasCard";

const { rpc, toast } = vi.hoisted(() => ({ rpc: vi.fn(), toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/useClienteAuth", () => ({ getPortalToken: () => "token" }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));

const pendente: AditivoPortal = {
  id: "a1",
  projeto_nome: "Edifício Aurora",
  descricao: "Nova fachada",
  motivo: "Pedido do cliente",
  valor: 1500,
  impacto_prazo_dias: 10,
  responder_ate: "2027-01-10",
  status: "pendente_aprovacao",
  enviado_em: "2027-01-02T12:00:00Z",
  resposta: null,
  respondido_em: null,
  respondido_por: null,
  comentario: null,
};

let lista: AditivoPortal[] = [];
let erroResposta: unknown = null;

function montar(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
it("na prévia do escritório, a resposta fica desligada", async () => {
  sessionStorage.setItem("pilar_portal_previa", "/projetos/p1");
  lista = [pendente];
  montar(<PortalAditivos projetoId="p1" />);
  fireEvent.change(await screen.findByLabelText(/Seu nome/), { target: { value: "Ana Souza" } });
  expect(screen.getByRole("button", { name: "Aceitar" })).toBeDisabled();
  sessionStorage.clear();
});

const preencher = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const botao = (name: string) => screen.getByRole("button", { name });
const confirmar = (name: string) =>
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  lista = [pendente];
  erroResposta = null;
  rpc.mockImplementation(async (nome: string) =>
    nome === "portal_listar_aditivos" ? { data: lista, error: null } : { data: null, error: erroResposta }
  );
});
afterEach(cleanup);

describe("PortalAditivos", () => {
  it("aceita o envio que o cliente leu, com o nome dele", async () => {
    montar(<PortalAditivos projetoId="p1" />);
    await screen.findByText("Nova fachada");
    expect(screen.getByText("+10 dias")).toBeTruthy();
    expect(botao("Aceitar")).toHaveProperty("disabled", true);

    preencher(/nome completo/i, "Maria Dona");
    fireEvent.click(botao("Aceitar"));
    confirmar("Confirmar aceite");

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Aditivo aceito"));
    expect(rpc).toHaveBeenCalledWith("portal_responder_aditivo", {
      p_token: "token",
      p_aditivo: "a1",
      p_resposta: "aceito",
      p_nome: "Maria Dona",
      p_enviado_em: pendente.enviado_em,
      p_comentario: undefined,
    });
  });

  it("só recusa com comentário e mostra a mensagem do banco quando falha", async () => {
    erroResposta = { code: "P0001", message: "O aditivo foi atualizado." };
    montar(<PortalAditivos />);
    await screen.findByText(/Edifício Aurora/);
    preencher(/nome completo/i, "Maria Dona");
    expect(botao("Recusar")).toHaveProperty("disabled", true);

    preencher(/comentário/i, "Fora do orçamento");
    fireEvent.click(botao("Recusar"));
    confirmar("Confirmar recusa");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("O aditivo foi atualizado."));
  });

  it("mostra o que já foi decidido sem campos de resposta", async () => {
    lista = [
      {
        ...pendente,
        id: "a2",
        impacto_prazo_dias: 0,
        resposta: "recusado",
        respondido_por: "Maria Dona",
        respondido_em: "2027-01-03T12:00:00Z",
        comentario: "Caro",
      },
      { ...pendente, id: "a3", status: "rejeitado" },
    ];
    montar(<PortalAditivos projetoId="p1" />);
    await screen.findByText(/Recusado por Maria Dona/);
    expect(screen.getByText("Cancelado pelo escritório")).toBeTruthy();
    expect(screen.getByText("Não muda")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aceitar" })).toBeNull();
  });

  it("no início do portal esconde os já respondidos", async () => {
    lista = [{ ...pendente, status: "aprovado" }];
    const { container } = montar(<PortalAditivos mostrar="pendentes" />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});

describe("PortalAditivos no início do portal", () => {
  it("abre resumido e mostra a resposta ao tocar em Ver e responder", async () => {
    lista = [pendente];
    montar(<PortalAditivos mostrar="pendentes" resumido />);
    const abrir = await screen.findByRole("button", { name: "Ver e responder" });
    expect(screen.queryByLabelText("Seu nome completo")).not.toBeInTheDocument();
    fireEvent.click(abrir);
    expect(screen.getByLabelText("Seu nome completo")).toBeInTheDocument();
  });
});

describe("PendenciasCard com aditivo esperando resposta", () => {
  it("não diz que não há pendência", () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <PendenciasCard baseUrl="/p" parcelas={[]} haOutraPendencia />
      </MemoryRouter>
    );
    expect(container.textContent).toBe("");
    rerender(
      <MemoryRouter>
        <PendenciasCard baseUrl="/p" parcelas={[]} />
      </MemoryRouter>
    );
    expect(screen.getByText("Nada pendente")).toBeTruthy();
  });
});
