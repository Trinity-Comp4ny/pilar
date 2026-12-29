import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MemoryRouter } from "react-router-dom";
import type { Projeto } from "@/types/projetos";

// Visão "Disciplinas" da página Projetos: agrupa as atribuições por disciplina, KPIs,
// busca, filtros por status e projeto, expandir/recolher, grupos e linhas, vazio e
// carregamento; ações de grupo só para quem edita.

vi.mock("@/pages/projetos/components/DisciplinaGrupoAcoes", () => ({
  DisciplinaGrupoAcoes: ({ nome }: { nome: string }) => <span>acoes:{nome}</span>,
}));

const conf = vi.hoisted(() => ({
  evidencias: new Map<string, unknown>(),
  pedir: vi.fn(async () => {}),
  aplicar: vi.fn(async () => {}),
  confirmar: vi.fn(async () => {}),
}));
vi.mock("@/hooks/useConfirmacoes", () => ({
  useEvidencias: () => ({ data: conf.evidencias }),
  usePedirConfirmacao: () => ({ mutateAsync: conf.pedir, isPending: false }),
  useAplicarPrevisao: () => ({ mutateAsync: conf.aplicar, isPending: false }),
  useConfirmarDisciplina: () => ({ mutateAsync: conf.confirmar, isPending: false }),
}));

Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

import { DisciplinasTab } from "./DisciplinasTab";

const d = (disciplina: string, status: string, resp: string, previsao?: string, final?: string) => ({
  id: `d-${disciplina}-${resp}`,
  disciplina,
  status,
  responsavel_id: resp ? `id-${resp}` : "",
  responsavel_nome: resp,
  responsaveis: resp ? [{ responsavel_id: `id-${resp}`, responsavel_nome: resp }] : [],
  data_previsao: previsao,
  data_final: final,
});

const projetos = [
  {
    id: "p-1",
    nome: "Residência Silva",
    status: "Em andamento",
    disciplinas: [
      d("Estrutural", "Concluído", "Ana", "2026-03-01", "2026-02-25"),
      d("Elétrica", "Em Andamento", "Bia", "2020-01-01"),
    ],
  },
  {
    id: "p-2",
    nome: "Galpão Norte",
    status: "Planejamento",
    disciplinas: [d("Estrutural", "Pendente", "Caio", "2099-01-01"), d("Hidráulica", "Não Iniciado", "")],
  },
] as unknown as Projeto[];

function montar(props: Partial<Parameters<typeof DisciplinasTab>[0]> = {}) {
  return render(
    <MemoryRouter>
      <TooltipProvider>
        <DisciplinasTab projetos={projetos} {...props} />
      </TooltipProvider>
    </MemoryRouter>
  );
}

function montarPorDisciplina(props: Parameters<typeof montar>[0] = {}) {
  const r = montar(props);
  fireEvent.click(screen.getByRole("button", { name: "Disciplina" }));
  return r;
}

function escolher(rotulo: string, opcao: string) {
  // "Projeto" existe no filtro e no agrupamento: o filtro é o que fica fora do grupo de visão.
  const visao = screen.getByRole("group", { name: "Agrupar disciplinas por" });
  const filtro = screen.getAllByRole("button", { name: new RegExp(`^${rotulo}(:|$)`) }).find((b) => !visao.contains(b));
  fireEvent.click(filtro!);
  fireEvent.click(within(screen.getByRole("listbox", { name: rotulo })).getByRole("option", { name: opcao }));
}

describe("DisciplinasTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    conf.evidencias = new Map();
  });

  it("carregando mostra o indicador", () => {
    montar({ isLoading: true });
    expect(screen.queryByText("Estrutural")).not.toBeInTheDocument();
  });

  it("agrupa por disciplina com KPIs", () => {
    montarPorDisciplina();
    expect(screen.getByText("Estrutural")).toBeInTheDocument();
    expect(screen.getByText("Elétrica")).toBeInTheDocument();
    expect(screen.getByText("Hidráulica")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Indicadores" }));
    expect(screen.getByText("Concluídas")).toBeInTheDocument();
    expect(screen.getByText("atribuições")).toBeInTheDocument();
  });

  it("busca sem resultado mostra o vazio e limpar filtros volta", () => {
    montarPorDisciplina();
    fireEvent.change(screen.getByPlaceholderText("Buscar disciplina..."), { target: { value: "paisagismo" } });
    expect(screen.getByText("Nenhuma disciplina encontrada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByText("Estrutural")).toBeInTheDocument();
  });

  it("busca por nome de projeto ou responsável também encontra", () => {
    montarPorDisciplina();
    fireEvent.change(screen.getByPlaceholderText("Buscar disciplina..."), { target: { value: "elé" } });
    expect(screen.getByText("Elétrica")).toBeInTheDocument();
    expect(screen.queryByText("Hidráulica")).not.toBeInTheDocument();
  });

  it("filtro por status e por projeto", () => {
    montarPorDisciplina();
    escolher("Status", "Pendente");
    expect(screen.getByText("Estrutural")).toBeInTheDocument();
    expect(screen.queryByText("Elétrica")).not.toBeInTheDocument();
    escolher("Status", "Todos os status");
    escolher("Projeto", "Galpão Norte");
    expect(screen.getByText("Hidráulica")).toBeInTheDocument();
    expect(screen.queryByText("Elétrica")).not.toBeInTheDocument();
  });

  it("expandir tudo mostra os projetos de cada disciplina; recolher esconde", () => {
    montarPorDisciplina();
    fireEvent.click(screen.getByRole("button", { name: /Expandir tudo/ }));
    expect(screen.getAllByText("Residência Silva").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Galpão Norte").length).toBeGreaterThan(0);
    expect(screen.getByText("Caio")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Recolher tudo/ }));
    expect(screen.queryByText("Caio")).not.toBeInTheDocument();
  });

  it("a linha mostra o status da disciplina, sem o do projeto", () => {
    montarPorDisciplina();
    fireEvent.click(screen.getByRole("button", { name: /Expandir tudo/ }));
    const eletrica = screen.getByRole("region", { name: "Elétrica" });
    expect(within(eletrica).getByText("Em andamento")).toBeInTheDocument();
    expect(screen.queryByText("Projeto:")).not.toBeInTheDocument();
  });

  it("os grupos começam fechados, com o andamento e as atrasadas à vista", () => {
    montar();
    expect(screen.queryByText("Galpão Norte")).not.toBeInTheDocument();
    const bia = screen.getByRole("region", { name: "Bia" });
    expect(bia).toHaveTextContent("0 de 1 concluída");
    expect(bia).toHaveTextContent("1 atrasada");
  });

  it("trocar de visão fecha os grupos", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Expandir tudo/ }));
    const visao = screen.getByRole("group", { name: "Agrupar disciplinas por" });
    fireEvent.click(within(visao).getByRole("button", { name: "Projeto" }));
    expect(screen.getByRole("button", { name: /Expandir tudo/ })).toBeInTheDocument();
  });

  it("expandir um grupo só pelo cabeçalho", () => {
    montarPorDisciplina();
    fireEvent.click(screen.getByText("Hidráulica"));
    expect(screen.getAllByText("Galpão Norte").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("Hidráulica"));
  });

  it("abre por responsável, com um grupo por pessoa e quem não tem dono no fim", () => {
    montar();
    expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual([
      "Ana",
      "Bia",
      "Caio",
      "Sem responsável",
    ]);
    fireEvent.click(screen.getByRole("button", { name: /^Caio/ }));
    expect(within(screen.getByRole("region", { name: "Caio" })).getByText("Galpão Norte")).toBeInTheDocument();
  });

  it("por prazo põe as atrasadas primeiro e as concluídas por último", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Prazo" }));
    const grupos = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"));
    expect(grupos[0]).toBe("Atrasadas");
    expect(grupos.at(-1)).toBe("Concluídas");
  });

  it("mostra a evidência e quem confirmou; o filtro separa quem está sem confirmação", () => {
    conf.evidencias = new Map([
      [
        "d-Elétrica-Bia",
        {
          fonte: "google_drive",
          leitura_ok: true,
          arquivo_em: new Date().toISOString(),
          arquivos_novos: 2,
          arquivos_alterados: 0,
          arquivo_sem_resposta: true,
          sem_confirmacao: true,
        },
      ],
    ]);
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Expandir tudo/ }));
    expect(screen.getByText("2 arquivos novos")).toBeInTheDocument();
    escolher("Atenção", "Sem confirmação");
    expect(screen.getByText("Elétrica")).toBeInTheDocument();
    expect(screen.queryByText("Hidráulica")).not.toBeInTheDocument();
  });

  it("ações de grupo aparecem só para quem edita", () => {
    const { unmount } = montarPorDisciplina({ canEdit: true, onChanged: vi.fn() });
    expect(screen.getByText("acoes:Estrutural")).toBeInTheDocument();
    unmount();
    montarPorDisciplina({ canEdit: false });
    expect(screen.queryByText(/acoes:/)).not.toBeInTheDocument();
  });

  it("pedir confirmação só existe para quem edita e para disciplina aberta", async () => {
    const user = userEvent.setup();
    const expandir = () => user.click(screen.getByRole("button", { name: /Expandir tudo/ }));
    const { unmount } = montar({ canEdit: true, onChanged: vi.fn() });
    await expandir();
    await user.click(screen.getByRole("button", { name: "Mais ações de Elétrica, Residência Silva" }));
    await user.click(screen.getByRole("menuitem", { name: "Pedir confirmação" }));
    expect(conf.pedir).toHaveBeenCalledWith("d-Elétrica-Bia");
    await user.click(screen.getByRole("button", { name: "Mais ações de Estrutural, Residência Silva" }));
    expect(screen.queryByRole("menuitem", { name: "Pedir confirmação" })).not.toBeInTheDocument();
    unmount();
    montar();
    await expandir();
    await user.click(screen.getByRole("button", { name: "Mais ações de Elétrica, Residência Silva" }));
    expect(screen.queryByRole("menuitem", { name: "Registrar situação" })).not.toBeInTheDocument();
  });

  it("sem projetos mostra o vazio", () => {
    montar({ projetos: [] });
    expect(screen.getByText("Nenhuma disciplina encontrada")).toBeInTheDocument();
  });
});
