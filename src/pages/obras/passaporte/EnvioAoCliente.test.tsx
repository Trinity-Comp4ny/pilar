import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Planta } from "@/lib/planta";
import { ambiente } from "@/lib/passaporte/exemplos.fixture";

const h = vi.hoisted(() => ({ rpc: vi.fn(), pode: true }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => h.pode }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { EnvioAoCliente } from "./EnvioAoCliente";
import type { PlantaDoPdf } from "@/lib/passaporte/pdf";
import { plantaParaEnvio, type SituacaoDoEnvio } from "./useEnvioDoPassaporte";

const naoEnviado: SituacaoDoEnvio = {
  no_portal: true,
  enviado_em: null,
  mudou: false,
  planta_lida_em: null,
  vista_em: null,
  vista_por_nome: null,
};
const enviado = { ...naoEnviado, enviado_em: "2026-12-18T15:00:00Z" };
const pavimento = {
  nome: "Térreo",
  base: [[0, 0, 5, 5]],
  comodos: [{ n: "COZ", x: 1, y: 1 }],
  rotas: [{ p: [[0, 0]] }],
  equip: [],
  pilares: [{ poly: [] }],
  vigas: [],
  fontes: [{ nome: "arquivo.pdf" }],
};
const planta = {
  planta: { obra: "Obra", pavs: [pavimento] } as unknown as Planta,
  nomes: [],
  lidaEm: "2026-12-10T12:00:00+00:00",
} as PlantaDoPdf;

let situacao: SituacaoDoEnvio[] | null;
let falha: string | null;

function montar(props: Partial<React.ComponentProps<typeof EnvioAoCliente>> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <EnvioAoCliente
        obraId="o1"
        dados={{ ambientes: [ambiente("a1", "Cozinha")], itens: [], fotos: [] }}
        planta={null}
        lendoAPlanta={false}
        {...props}
      />
    </QueryClientProvider>
  );
}

describe("Envio do passaporte ao cliente", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.pode = true;
    situacao = [naoEnviado];
    falha = null;
    h.rpc.mockImplementation(async (nome: string) =>
      falha === nome
        ? { data: null, error: { message: "falhou" } }
        : { data: nome === "obra_passaporte_situacao" ? situacao : null, error: null }
    );
  });

  it("envia pela primeira vez, com a planta enxuta", async () => {
    montar({ planta });
    fireEvent.click(await screen.findByRole("button", { name: "Enviar ao cliente" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Passaporte enviado ao portal"));
    expect(h.rpc).toHaveBeenCalledWith("obra_passaporte_enviar", {
      p_obra: "o1",
      p_planta: plantaParaEnvio(planta),
      p_planta_lida_em: planta.lidaEm,
    });
    expect(plantaParaEnvio(planta).pavs[0]).toMatchObject({ nome: "Térreo", rotas: [], pilares: [], fontes: [] });
  });

  it("sem planta, envia só o conteúdo", async () => {
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Enviar ao cliente" }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith("obra_passaporte_enviar", { p_obra: "o1" }));
  });

  it("não envia vazio nem antes de a planta carregar", async () => {
    const { unmount } = montar({ dados: { ambientes: [], itens: [], fotos: [] } });
    expect(await screen.findByRole("button", { name: "Enviar ao cliente" })).toBeDisabled();
    unmount();
    montar({ lendoAPlanta: true });
    expect(await screen.findByRole("button", { name: "Enviar ao cliente" })).toBeDisabled();
  });

  it("versão em dia não oferece novo envio", async () => {
    situacao = [enviado];
    montar();
    expect(await screen.findByText("O cliente vê a versão atual")).toBeInTheDocument();
    expect(screen.getByText("Enviada em 18/12/2026. Ainda não aberta.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar de novo" })).not.toBeInTheDocument();
  });

  it("avisa que mudou e quem abriu a versão enviada", async () => {
    situacao = [{ ...enviado, mudou: true, vista_em: "2026-12-19T12:00:00Z", vista_por_nome: "Helena" }];
    montar();
    expect(await screen.findByText("Você mudou o passaporte depois do envio")).toBeInTheDocument();
    expect(
      screen.getByText("O cliente vê a versão de 18/12/2026. Aberta por Helena em 19/12/2026.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar de novo" })).toBeEnabled();
  });

  it("planta lida de novo também conta como mudança", async () => {
    situacao = [{ ...enviado, planta_lida_em: "2026-12-10T12:00:00.000Z" }];
    const { unmount } = montar({ planta });
    expect(await screen.findByText("O cliente vê a versão atual")).toBeInTheDocument();
    unmount();
    montar({ planta: { ...planta, lidaEm: "2026-12-20T12:00:00Z" } });
    expect(await screen.findByRole("button", { name: "Enviar de novo" })).toBeInTheDocument();
  });

  it("tira do portal depois de confirmar, e avisa se falhar", async () => {
    situacao = [enviado];
    falha = "obra_passaporte_retirar";
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Tirar do portal" }));
    const confirmar = within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Tirar do portal" });
    fireEvent.click(confirmar);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("O passaporte continua no portal", expect.anything()));
    falha = null;
    fireEvent.click(confirmar);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Passaporte retirado do portal"));
  });

  it("avisa quando o envio falha", async () => {
    falha = "obra_passaporte_enviar";
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Enviar ao cliente" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Passaporte não enviado", expect.anything()));
  });

  it("quem não edita o portal só lê; obra fora do portal explica", async () => {
    h.pode = false;
    const { unmount } = montar();
    expect(await screen.findByText("O cliente ainda não vê o passaporte")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();
    situacao = [{ ...naoEnviado, no_portal: false }];
    montar();
    expect(await screen.findByText(/não aparece no portal do cliente/)).toBeInTheDocument();
  });

  it("sem resposta da situação, não mostra nada", async () => {
    situacao = [];
    const { container } = montar();
    await waitFor(() => expect(h.rpc).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
