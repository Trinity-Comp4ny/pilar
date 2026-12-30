import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { MetaRow, MetaView } from "@/lib/metas";
import { MetaCard } from "./MetaCard";

/**
 * Cartão de meta: nome, área, barra e "8 de 10". O resto (editar, histórico,
 * excluir) fica no menu; valor restrito não mostra número.
 */

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc } }));

const META: MetaRow = {
  id: "m1",
  nome: "Entregar 10 projetos",
  alvo: 10,
  atual: 2,
  prazo: "2026-12-31",
  categoria: null,
  pessoa_id: null,
  descricao: null,
  unidade: "quantity",
  unidade_rotulo: null,
  indicador: null,
  periodo_inicio: null,
  recorrencia: "nenhuma",
  created_at: "2026-01-01T00:00:00Z",
};

const view = (meta: Partial<MetaRow> = {}, v: Partial<MetaView> = {}): MetaView => ({
  meta: { ...META, ...meta },
  atual: 2,
  restrito: false,
  janelaInicio: null,
  janelaFim: null,
  percent: 20,
  status: "em_andamento",
  ...v,
});

function renderCard(v: MetaView, pessoa: string | null = null) {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MetaCard view={v} pessoa={pessoa} onEdit={onEdit} onDelete={onDelete} />
    </QueryClientProvider>
  );
  const user = userEvent.setup();
  const abrirMenu = () => user.click(screen.getByRole("button", { name: /Mais ações de/ }));
  return { onEdit, onDelete, user, abrirMenu };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("MetaCard", () => {
  it("meta manual: área, andamento, pessoa e prazo; sem histórico no menu", async () => {
    const { user, onEdit, onDelete, abrirMenu } = renderCard(view({ categoria: "comercial" }), "Rita Alves");
    expect(screen.getByText("Comercial")).toBeInTheDocument();
    expect(screen.getByText("2 de 10")).toBeInTheDocument();
    expect(screen.getByText("Rita Alves · até 31/12/2026")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progresso de Entregar 10 projetos" })).toHaveAttribute(
      "aria-valuenow",
      "20"
    );
    await abrirMenu();
    expect(screen.queryByRole("menuitem", { name: "Ver histórico" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Editar" }));
    await abrirMenu();
    await user.click(screen.getByRole("menuitem", { name: "Excluir" }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("dinheiro aparece curto, com o valor exato no title", () => {
    renderCard(view({ unidade: "currency", alvo: 250000 }, { atual: 180000 }));
    const texto = screen.getByText(/180\s?mil de R\$\s?250\s?mil/);
    expect(texto.title.replace(/\s/g, " ")).toBe("R$ 180.000 de R$ 250.000");
  });

  it("valor restrito esconde o andamento", () => {
    renderCard(view({ indicador: "lucro", unidade: "currency" }, { restrito: true, atual: null, percent: 0 }));
    expect(screen.getByText("Sem acesso ao valor")).toBeInTheDocument();
    expect(screen.getByText("Financeiro")).toBeInTheDocument();
    expect(screen.queryByText(/ de /)).not.toBeInTheDocument();
  });

  it("situação só aparece quando atrasada ou concluída", () => {
    const { rerender } = render(<MetaCardSolto v={view()} />);
    expect(screen.queryByText(/Em andamento/)).not.toBeInTheDocument();
    rerender(<MetaCardSolto v={view({}, { status: "atrasada" })} />);
    expect(screen.getByText(/Atrasada/)).toBeInTheDocument();
    rerender(<MetaCardSolto v={view({}, { status: "concluida" })} />);
    expect(screen.getByText(/Concluída/)).toBeInTheDocument();
  });

  it("recorrente com indicador: o menu abre o histórico, inclusive restrito", async () => {
    h.rpc.mockResolvedValue({
      data: [
        { janela_inicio: "2026-11-01", janela_fim: "2026-11-30", atual: 10, restrito: false },
        { janela_inicio: "2026-10-01", janela_fim: "2026-10-31", atual: null, restrito: true },
      ],
      error: null,
    });
    const { user, abrirMenu } = renderCard(view({ indicador: "projetos_concluidos", recorrencia: "mensal" }));
    expect(h.rpc).not.toHaveBeenCalled();
    await abrirMenu();
    await user.click(screen.getByRole("menuitem", { name: "Ver histórico" }));
    expect(await screen.findByText("Sem acesso")).toBeInTheDocument();
    expect(screen.getByText(/\(100%\)/)).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("rpc_meta_historico", { p_meta_id: "m1", p_periodos: 6 });
    await abrirMenu();
    await user.click(screen.getByRole("menuitem", { name: "Ocultar histórico" }));
    expect(screen.queryByText("Sem acesso")).not.toBeInTheDocument();
  });

  it("erro do histórico avisa em vez de lista vazia silenciosa", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    const { user, abrirMenu } = renderCard(view({ indicador: "projetos_concluidos", recorrencia: "trimestral" }));
    await abrirMenu();
    await user.click(screen.getByRole("menuitem", { name: "Ver histórico" }));
    expect(await screen.findByText("Não foi possível carregar o histórico.")).toBeInTheDocument();
  });
});

const MetaCardSolto = ({ v }: { v: MetaView }) => (
  <MetaCard view={v} pessoa={null} onEdit={() => undefined} onDelete={() => undefined} />
);
