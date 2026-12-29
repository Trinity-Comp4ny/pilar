import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ambiente, foto, item, obraExemplo } from "@/lib/passaporte/exemplos.fixture";

const h = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn(), pdf: vi.fn(), fotosDoPdf: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: h.rpc, functions: { invoke: h.invoke }, auth: {} },
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/passaporte/pdf", () => ({ gerarPassaportePdf: h.pdf }));
vi.mock("@/lib/passaporte/fotos", () => ({ carregarFotos: h.fotosDoPdf }));

import { PassaportePortal } from "./PassaportePortal";
import type { PassaporteEnviado } from "./usePassaportePortal";

const planta = { obra: "", pavs: [] };
const enviado: PassaporteEnviado = {
  conteudo: {
    obra: obraExemplo,
    ambientes: [
      ambiente("a1", "Cozinha", { pavimento: "Térreo", area_m2: 18, observacoes: "Sobrou uma caixa." }),
      ambiente("a2", "Varanda"),
    ],
    itens: [
      item("material", "Porcelanato", { ambiente_id: "a1", onde: "Piso", referencia: "Portobello" }),
      item("garantia", "Bancada", { ambiente_id: "a1", responsavel: "Marmoraria", vale_ate: "2027-12-10" }),
      item("manutencao", "Revisar rejunte", { ambiente_id: "a1", frequencia: "uma vez por ano" }),
      item("equipe", "Hidráulica", { responsavel: "Hidro Souza" }),
    ],
    fotos: [foto("f0", null, "capa.jpg"), foto("f1", "a1", "pia.jpg", "Parede da pia")],
  },
  planta: null,
  planta_lida_em: null,
  enviado_em: "2026-12-18T15:00:00Z",
  escritorio: { nome: "Escritório", logo_url: null },
};

function montar(props: { previa?: boolean; passaporte?: PassaporteEnviado } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/cliente/obra/o1?aba=passaporte"]}>
        <PassaportePortal obraId="o1" passaporte={enviado} {...props} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}
const bloco = (nome: string) => within(screen.getByRole("region", { name: nome }));

describe("Passaporte no portal do cliente", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.setItem("pilar_portal_token", "tok");
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    h.rpc.mockImplementation(async (nome: string) => ({
      data: nome === "portal_passaporte_obra" ? { ...enviado, planta } : null,
      error: null,
    }));
    h.invoke.mockResolvedValue({
      data: {
        passaporte_fotos: [
          { path: "capa.jpg", signed_url: "https://x/capa.jpg" },
          { path: "pia.jpg", signed_url: "https://x/pia.jpg" },
        ],
      },
      error: null,
    });
    h.fotosDoPdf.mockResolvedValue({ fotos: new Map(), capa: null });
    h.pdf.mockResolvedValue(new Blob(["pdf"]));
  });

  it("mostra quem enviou, os ambientes, as garantias e quem fez", async () => {
    montar();
    expect(screen.getByText(/Enviado por Escritório em 18\/12\/2026/)).toBeInTheDocument();
    expect(bloco("Ambientes").getByRole("button")).toHaveTextContent("Cozinha1 foto · 3 itens");
    expect(screen.getByText("Sem registro: Varanda.")).toBeInTheDocument();
    expect(bloco("Garantias").getByText("até 10/12/2027")).toBeInTheDocument();
    expect(bloco("Manutenção").getByText("uma vez por ano")).toBeInTheDocument();
    expect(bloco("Quem fez").getByText("Hidro Souza")).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('img[src="https://x/capa.jpg"]')).not.toBeNull());
    expect(h.invoke).toHaveBeenCalledWith("portal-obra-fotos", {
      body: { session_token: "tok", passaporte_obra_id: "o1" },
    });
  });

  it("abre o ambiente, amplia a foto e volta", async () => {
    montar();
    fireEvent.click(bloco("Ambientes").getByRole("button"));
    expect(screen.getByRole("heading", { name: "Cozinha" })).toBeInTheDocument();
    expect(bloco("Materiais usados").getByText("Portobello")).toBeInTheDocument();
    expect(bloco("Observações").getByText("Sobrou uma caixa.")).toBeInTheDocument();
    const ampliar = screen.getByRole("button", { name: /Ampliar foto 1: Parede da pia/ });
    await waitFor(() => expect(ampliar).toBeEnabled());
    fireEvent.click(ampliar);
    expect(within(await screen.findByRole("dialog")).getByText(/Parede da pia/)).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Ambientes" }));
    expect(screen.getByRole("heading", { name: "Passaporte da obra" })).toBeInTheDocument();
  });

  it("conta como aberto só quando é o cliente", async () => {
    const { unmount } = montar({ previa: true });
    expect(h.rpc).not.toHaveBeenCalledWith("portal_passaporte_visto", expect.anything());
    unmount();
    montar();
    await waitFor(() =>
      expect(h.rpc).toHaveBeenCalledWith("portal_passaporte_visto", { p_token: "tok", p_obra_id: "o1" })
    );
  });

  it("baixa o PDF com a planta e com as fotos assinadas para o portal", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Passaporte baixado"));
    expect(h.rpc).toHaveBeenCalledWith("portal_passaporte_obra", {
      p_token: "tok",
      p_obra_id: "o1",
      p_com_planta: true,
    });
    expect(h.pdf.mock.calls[0][0]).toMatchObject({
      escritorio: { nome: "Escritório" },
      planta: { planta, nomes: [], lidaEm: null },
    });
    const assinar = h.fotosDoPdf.mock.calls[0][2];
    expect((await assinar(["pia.jpg"])).get("pia.jpg")).toBe("https://x/pia.jpg");
  });

  it("sem planta enviada, o PDF sai sem ela", async () => {
    h.rpc.mockResolvedValue({ data: enviado, error: null });
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }));
    await waitFor(() => expect(h.pdf).toHaveBeenCalled());
    expect(h.pdf.mock.calls[0][0].planta).toBeNull();
  });

  it("avisa quando a leitura da planta ou das fotos falha", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: "caiu" } });
    h.invoke.mockResolvedValue({ data: null, error: new Error("caiu") });
    montar();
    expect(await screen.findByRole("alert")).toHaveTextContent("As fotos não abriram");
    fireEvent.click(screen.getByRole("button", { name: "Baixar PDF" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it("passaporte só da obra toda não mostra ambientes nem pede foto", () => {
    montar({ passaporte: { ...enviado, conteudo: { ...enviado.conteudo, ambientes: [], itens: [], fotos: [] } } });
    expect(screen.queryByRole("region", { name: "Ambientes" })).not.toBeInTheDocument();
    expect(h.invoke).not.toHaveBeenCalled();
  });
});
