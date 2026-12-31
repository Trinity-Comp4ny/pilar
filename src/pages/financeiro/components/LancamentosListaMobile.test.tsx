import { isPaidStatus } from "@/lib/pagamento";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { isOverdue } from "./lancamentosRows";
import { LancamentosListaMobile } from "./LancamentosListaMobile";

// Lista de lançamentos do celular: agrupamento por dia com rótulo relativo,
// texto de apoio, deslizar para revelar "Marcar pago", toque/teclado abrem o
// detalhe, estados de carregando/vazio e "Carregar mais".

// O gesto real, sem o carregamento sob demanda (que só existe em tela de toque).
vi.mock("@/components/mobile/SwipeRow", async () => ({
  SwipeRow: (await import("@/components/mobile/SwipeRowImpl")).SwipeRowImpl,
}));

function lanc(p: Partial<Lancamento>): Lancamento {
  return {
    id: "d-1",
    tipo: "despesa",
    data_vencimento: "2026-11-10",
    data_efetivacao: null,
    data_competencia: null,
    descricao: "Aluguel",
    valor: 3000,
    status: "Pendente",
    categoria_id: null,
    categoria_nome: null,
    projeto_id: null,
    projeto_nome: null,
    centro_custo_id: null,
    conta_id: null,
    conta_nome: null,
    contraparte_id: null,
    contraparte_tipo: null,
    contraparte_nome: null,
    forma_pagamento: null,
    cartao_id: null,
    parcela_numero: null,
    parcela_total: null,
    grupo_parcela: null,
    grupo_tipo: null,
    grupo_status: null,
    grupo_total_original: null,
    tags: null,
    transferencia_par_id: null,
    ...p,
  };
}

type Props = Parameters<typeof LancamentosListaMobile>[0];

function setup(p: Partial<Props> = {}) {
  const props: Props = {
    items: [],
    loading: false,
    temFiltro: false,
    canEdit: true,
    comAnexo: () => false,
    isPaid: isPaidStatus,
    isOverdue,
    onOpen: vi.fn(),
    onMarkPaid: vi.fn(),
    onDelete: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    onLoadMore: vi.fn(),
    ...p,
  };
  render(<LancamentosListaMobile {...props} />);
  return props;
}

const nb = (s: string | null | undefined) => (s ?? "").replace(/\u00a0/g, " ");
const linha = (descricao: string) => screen.getByRole("button", { name: new RegExp(`^${descricao},`) });

/** Arrasta a linha com o dedo e solta: direita dá baixa, esquerda exclui. */
function deslizar(linha: HTMLElement, lado: "direita" | "esquerda", distancia = 100) {
  const el = linha.parentElement as HTMLElement;
  const toque = { pointerType: "touch", pointerId: 1, clientY: 10 };
  fireEvent.pointerDown(el, { ...toque, clientX: 200 });
  fireEvent.pointerMove(el, { ...toque, clientX: lado === "direita" ? 200 + distancia : 200 - distancia });
  fireEvent.pointerUp(el, toque);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 10, 12, 0));
  Element.prototype.setPointerCapture = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe("LancamentosListaMobile: estados", () => {
  it("carregando sem itens mostra o loader", () => {
    setup({ loading: true });
    expect(screen.getByText("Buscando lançamentos")).toBeInTheDocument();
  });

  it("vazio de verdade convida a registrar", () => {
    setup();
    expect(screen.getByText("Nenhum lançamento ainda")).toBeInTheDocument();
  });

  it("vazio por filtro sugere mudar o período", () => {
    setup({ temFiltro: true });
    expect(screen.getByText("Nenhum lançamento com esses filtros")).toBeInTheDocument();
    expect(screen.getByText("Mude o período ou limpe os filtros para ver mais.")).toBeInTheDocument();
  });

  it("'Carregar mais' busca a próxima página", () => {
    const p = setup({ items: [lanc({})], hasNextPage: true });
    fireEvent.click(screen.getByRole("button", { name: "Carregar mais" }));
    expect(p.onLoadMore).toHaveBeenCalled();
  });
});

describe("LancamentosListaMobile: agrupamento e conteúdo", () => {
  it("agrupa dias seguidos com rótulo relativo (hoje, ontem, amanhã, dia da semana, sem data)", () => {
    setup({
      items: [
        lanc({ id: "1", descricao: "Hoje A", data_vencimento: "2026-11-10" }),
        lanc({ id: "2", descricao: "Hoje B", data_vencimento: "2026-11-10" }),
        lanc({ id: "3", descricao: "Amanhã", data_vencimento: "2026-11-11" }),
        lanc({ id: "4", descricao: "Ontem", data_vencimento: "2026-11-09" }),
        lanc({ id: "5", descricao: "Sexta", data_vencimento: "2026-11-13" }),
        lanc({ id: "6", descricao: "Sem", data_vencimento: undefined }),
      ],
    });
    // O cabeçalho do dia também traz o líquido do dia; o rótulo é o primeiro span.
    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.querySelector("span")?.textContent);
    expect(titulos).toEqual(["Hoje, 10 nov", "Amanhã, 11 nov", "Ontem, 9 nov", "sexta-feira, 13 nov", "Sem data"]);
    const hoje = screen.getByText("Hoje, 10 nov").closest("section") as HTMLElement;
    expect(within(hoje).getAllByRole("button", { name: /despesa/ })).toHaveLength(2);
  });

  it("mostra apoio, situação, parcela e sinal do valor por tipo", () => {
    setup({
      items: [
        lanc({
          id: "a",
          descricao: "Notebook",
          projeto_nome: "Torre",
          contraparte_nome: "Loja",
          parcela_numero: 2,
          parcela_total: 3,
        }),
        lanc({
          id: "b",
          tipo: "receita",
          descricao: "Honorários",
          categoria_nome: "Projetos",
          status: "Recebido",
          data_efetivacao: "2026-11-10",
          valor: 5000,
        }),
        lanc({ id: "c", tipo: "receita", descricao: "Medição", data_vencimento: "2026-11-20" }),
        lanc({ id: "d", descricao: "Luz", data_vencimento: "2026-11-01" }),
        lanc({ id: "e", tipo: "transferencia", descricao: "Reserva", conta_nome: "Itaú", valor: 700 }),
      ],
    });
    const notebook = linha("Notebook");
    expect(within(notebook).getByText("A pagar")).toBeInTheDocument();
    expect(within(notebook).getByText("Torre · Loja · 2/3")).toBeInTheDocument();
    expect(nb(notebook.textContent)).toContain("−R$ 3.000,00");

    const honor = linha("Honorários");
    expect(within(honor).getByText("Projetos · Recebido")).toBeInTheDocument();
    expect(nb(honor.textContent)).toContain("+R$ 5.000,00");
    expect(within(honor).queryByText("A receber")).not.toBeInTheDocument();

    expect(within(linha("Medição")).getByText("A receber")).toBeInTheDocument();
    expect(within(linha("Luz")).getByText("Atrasado")).toBeInTheDocument();

    const reserva = screen.getByRole("button", { name: /^Reserva, transferência/ });
    expect(within(reserva).getByText("Itaú")).toBeInTheDocument();
    expect(nb(reserva.textContent)).toContain("⇄R$ 700,00");
  });

  it("transferência ou já paga: deslizar para a direita não dá baixa", () => {
    const p = setup({
      items: [
        lanc({ id: "a", tipo: "transferencia", descricao: "Reserva" }),
        lanc({ id: "b", status: "Pago", descricao: "Paga" }),
      ],
    });
    deslizar(linha("Reserva"), "direita");
    deslizar(linha("Paga"), "direita");
    expect(p.onMarkPaid).not.toHaveBeenCalled();
  });
});

describe("LancamentosListaMobile: toque, teclado e deslizar", () => {
  it("toque e Enter/Espaço abrem o detalhe; outra tecla não", () => {
    const l = lanc({});
    const p = setup({ items: [l] });
    fireEvent.click(linha("Aluguel"));
    fireEvent.keyDown(linha("Aluguel"), { key: "Enter" });
    fireEvent.keyDown(linha("Aluguel"), { key: " " });
    fireEvent.keyDown(linha("Aluguel"), { key: "a" });
    expect(p.onOpen).toHaveBeenCalledTimes(3);
    expect(p.onOpen).toHaveBeenCalledWith(l);
  });

  it("direita dá baixa e esquerda pede exclusão, sem abrir o detalhe", () => {
    const l = lanc({});
    const p = setup({ items: [l] });
    deslizar(linha("Aluguel"), "direita");
    expect(p.onMarkPaid).toHaveBeenCalledWith(l);
    fireEvent.click(linha("Aluguel")); // clique que sobra do arraste
    deslizar(linha("Aluguel"), "esquerda");
    expect(p.onDelete).toHaveBeenCalledWith(l);
    fireEvent.click(linha("Aluguel"));
    expect(p.onOpen).not.toHaveBeenCalled();
    fireEvent.click(linha("Aluguel"));
    expect(p.onOpen).toHaveBeenCalledTimes(1);
  });

  it("durante o gesto diz o que acontece ao soltar", () => {
    setup({ items: [lanc({ tipo: "receita", descricao: "Honorários" })] });
    const el = linha("Honorários").parentElement as HTMLElement;
    const toque = { pointerType: "touch", pointerId: 1, clientY: 10 };
    fireEvent.pointerDown(el, { ...toque, clientX: 200 });
    fireEvent.pointerMove(el, { ...toque, clientX: 240 });
    expect(screen.getByText("Receber")).toBeInTheDocument();
    fireEvent.pointerMove(el, { ...toque, clientX: 300 });
    expect(screen.getByText("Solte para")).toBeInTheDocument();
    expect(screen.getByText("receber")).toBeInTheDocument();
  });

  it("sem permissão de edição, ou taxa do cartão, não há gesto", () => {
    const p = setup({ items: [lanc({})], canEdit: false });
    deslizar(linha("Aluguel"), "direita");
    deslizar(linha("Aluguel"), "esquerda");
    expect(p.onMarkPaid).not.toHaveBeenCalled();
    expect(p.onDelete).not.toHaveBeenCalled();
    const q = setup({ items: [lanc({ descricao: "Taxa", taxa_de_receita_id: "r-1" })] });
    deslizar(linha("Taxa"), "esquerda");
    expect(q.onDelete).not.toHaveBeenCalled();
  });
});
