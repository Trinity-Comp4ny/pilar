import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CampoCriavel } from "./CampoCriavel";

const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// O cmdk mede a lista e rola até o item ativo; o jsdom não tem nenhum dos dois.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);
Element.prototype.scrollIntoView ??= () => {};

const opcoes = [
  { id: "1", nome: "Serviços terceirizados" },
  { id: "2", nome: "Obras SP", codigo: "02" },
];

function Campo({ criar, semVinculo }: { criar?: (n: string) => Promise<string>; semVinculo?: string }) {
  const [v, setV] = useState("");
  return (
    <>
      <CampoCriavel
        ariaLabel="Categoria"
        comoNovo="categoria de despesa"
        value={v}
        onChange={setV}
        opcoes={opcoes}
        criar={criar}
        semVinculo={semVinculo}
      />
      <output>{v}</output>
    </>
  );
}

const abrir = () => fireEvent.click(screen.getByRole("combobox", { name: /^Categoria/ }));
const digitar = (texto: string) =>
  fireEvent.change(screen.getByPlaceholderText(/^Buscar( ou digitar um novo)?$/), { target: { value: texto } });
const nomes = () => screen.queryAllByRole("option").map((o) => o.textContent);

beforeEach(() => vi.clearAllMocks());

describe("CampoCriavel", () => {
  it("busca sem acento e pelo código, e escolhe", () => {
    render(<Campo criar={vi.fn()} />);
    abrir();
    digitar("servicos terceirizados");
    expect(nomes()).toEqual(["Serviços terceirizados"]);
    digitar("02");
    fireEvent.click(screen.getByRole("option", { name: /Obras SP$/ }));
    expect(screen.getByRole("status", { hidden: true })).toHaveTextContent("2");
    expect(screen.getByRole("combobox", { name: "Categoria: Obras SP" })).toBeInTheDocument();
  });

  it("nome novo: Enter cria, já escolhe e mostra antes de a lista voltar", async () => {
    const criar = vi.fn().mockResolvedValue("9");
    render(<Campo criar={criar} />);
    abrir();
    digitar("  Marketing   digital ");
    expect(nomes()).toEqual(['Adicionar "Marketing digital" como categoria de despesa']);
    fireEvent.keyDown(screen.getByPlaceholderText("Buscar ou digitar um novo"), { key: "Enter" });
    expect(await screen.findByRole("combobox", { name: "Categoria: Marketing digital" })).toBeInTheDocument();
    expect(criar).toHaveBeenCalledExactlyOnceWith("Marketing digital");
    expect(screen.getByRole("status", { hidden: true })).toHaveTextContent("9");
  });

  it("não oferece criar o que já existe, mesmo com caixa e acento diferentes", () => {
    render(<Campo criar={vi.fn()} />);
    abrir();
    digitar("OBRAS sp");
    expect(nomes()).toEqual(["02 · Obras SP"]);
  });

  it("falha ao criar avisa, mantém o que foi digitado e não escolhe nada", async () => {
    render(<Campo criar={vi.fn().mockRejectedValue(new Error("x"))} />);
    abrir();
    digitar("Marketing");
    fireEvent.click(screen.getByRole("option"));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Não foi possível adicionar "Marketing"', expect.anything())
    );
    expect(screen.getByPlaceholderText("Buscar ou digitar um novo")).toHaveValue("Marketing");
    expect(screen.getByRole("status", { hidden: true })).toBeEmptyDOMElement();
  });

  it("sem permissão só busca", () => {
    render(<Campo />);
    abrir();
    digitar("Marketing");
    expect(nomes()).toEqual([]);
    expect(screen.getByText("Nada com esse nome.")).toBeInTheDocument();
  });

  it("a opção de limpar volta para vazio", () => {
    render(<Campo semVinculo="Sem categoria" />);
    abrir();
    fireEvent.click(screen.getByRole("option", { name: "Serviços terceirizados" }));
    abrir();
    fireEvent.click(screen.getByRole("option", { name: "Sem categoria" }));
    expect(screen.getByRole("status", { hidden: true })).toBeEmptyDOMElement();
  });
});
