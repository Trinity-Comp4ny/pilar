import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FilterBar, FilterClear, FilterPopover, FilterSelect } from "./FilterBar";

const celular = vi.hoisted(() => ({ valor: false }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => celular.valor }));

const OPCOES = [
  { value: "todos", label: "Todos" },
  { value: "pago", label: "Pago" },
];

describe("FilterSelect", () => {
  it("no valor vazio mostra só o rótulo e não fica verde", () => {
    render(<FilterSelect label="Status" value="todos" emptyValue="todos" onChange={() => {}} options={OPCOES} />);
    const gatilho = screen.getByRole("button", { name: "Status" });
    expect(gatilho).toHaveTextContent("Status");
    expect(gatilho).not.toHaveClass("bg-brand-soft");
  });

  it("ativo mostra Rótulo: opção, fica verde e limpa pelo x", () => {
    const onChange = vi.fn();
    render(<FilterSelect label="Status" value="pago" emptyValue="todos" onChange={onChange} options={OPCOES} />);
    // O nome acessível acompanha o texto visível (WCAG 2.5.3, regra label-content-name-mismatch do Axe).
    const gatilho = screen.getByRole("button", { name: "Status: Pago" });
    expect(gatilho).toHaveTextContent("Status: Pago");
    expect(gatilho).toHaveClass("bg-brand-soft", "text-ink");
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtro Status" }));
    expect(onChange).toHaveBeenCalledWith("todos");
  });
});

describe("FilterClear", () => {
  it("não renderiza sem filtro ativo", () => {
    const { container } = render(<FilterClear count={0} onClick={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("mostra a contagem e dispara a limpeza", () => {
    const onClick = vi.fn();
    render(<FilterClear count={2} onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: /Limpar/ }));
    expect(onClick).toHaveBeenCalled();
  });
});

describe("FilterPopover", () => {
  it("com filtros ativos o gatilho fica verde e mostra a contagem", () => {
    render(
      <FilterPopover count={3} onClear={() => {}}>
        <div />
      </FilterPopover>
    );
    const gatilho = screen.getByRole("button", { name: "Filtros" });
    expect(gatilho).toHaveClass("bg-brand-soft");
    expect(gatilho).toHaveTextContent("3");
  });

  it("no celular abre como folha de baixo e fecha em Ver resultados", async () => {
    celular.valor = true;
    const onClear = vi.fn();
    render(
      <FilterPopover count={2} onClear={onClear}>
        <p>opções</p>
      </FilterPopover>
    );
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(await screen.findByRole("dialog", { name: "Filtros" })).toHaveTextContent("opções");
    fireEvent.click(screen.getByRole("button", { name: "Limpar tudo" }));
    expect(onClear).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ver resultados" }));
    await waitFor(() => expect(screen.queryByText("opções")).not.toBeInTheDocument());
    celular.valor = false;
  });

  it.each([
    [0, "Nenhum resultado"],
    [1, "Ver 1 resultado"],
    [12, "Ver 12 resultados"],
  ])("no celular o botão diz quantos resultados há (%i)", (resultados, nome) => {
    celular.valor = true;
    render(
      <FilterPopover count={0} onClear={vi.fn()} resultados={resultados}>
        <p>opções</p>
      </FilterPopover>
    );
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("button", { name: nome })).toBeInTheDocument();
    celular.valor = false;
  });
});

describe("FilterBar", () => {
  it("é uma toolbar e coloca `end` à direita", () => {
    render(<FilterBar end={<span>fim</span>}>miolo</FilterBar>);
    expect(screen.getByRole("toolbar", { name: "Filtros" })).toHaveTextContent("miolofim");
  });
});
