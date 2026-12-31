import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { AreaDeSoltar, CampoArquivo } from "./AreaDeSoltar";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const pdf = new File(["%PDF"], "planta.pdf", { type: "application/pdf" });
const foto = new File(["x"], "foto.png", { type: "image/png" });
const soltar = (arquivos: File[]) => ({ dataTransfer: { types: ["Files"], files: arquivos } });

describe("AreaDeSoltar", () => {
  it("mostra o aviso ao arrastar por cima e entrega o que foi solto", () => {
    const onArquivos = vi.fn();
    render(
      <AreaDeSoltar onArquivos={onArquivos}>
        <p>conteúdo</p>
      </AreaDeSoltar>
    );
    fireEvent.dragEnter(screen.getByText("conteúdo"), soltar([pdf]));
    expect(screen.getByRole("status")).toHaveTextContent("Solte o arquivo aqui");
    fireEvent.drop(screen.getByText("conteúdo"), soltar([pdf, foto]));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onArquivos).toHaveBeenCalledWith([pdf]);
  });

  it("recusa o que o accept não deixaria escolher", () => {
    const onArquivos = vi.fn();
    render(
      <AreaDeSoltar accept=".pdf" multiple onArquivos={onArquivos}>
        <p>conteúdo</p>
      </AreaDeSoltar>
    );
    fireEvent.drop(screen.getByText("conteúdo"), soltar([foto]));
    expect(onArquivos).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Tipo de arquivo não aceito", { description: "foto.png" });
  });

  it("desabilitada, não mostra aviso nem entrega", () => {
    const onArquivos = vi.fn();
    render(
      <AreaDeSoltar disabled onArquivos={onArquivos}>
        <p>conteúdo</p>
      </AreaDeSoltar>
    );
    fireEvent.dragOver(screen.getByText("conteúdo"), soltar([pdf]));
    fireEvent.drop(screen.getByText("conteúdo"), soltar([pdf]));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onArquivos).not.toHaveBeenCalled();
  });

  it("texto arrastado não é assunto da área", () => {
    render(
      <AreaDeSoltar onArquivos={vi.fn()}>
        <p>conteúdo</p>
      </AreaDeSoltar>
    );
    fireEvent.dragOver(screen.getByText("conteúdo"), { dataTransfer: { types: ["text/plain"], files: [] } });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("CampoArquivo", () => {
  it("escolhe pelo seletor, mostra o escolhido e deixa remover", async () => {
    const onArquivos = vi.fn();
    const onRemover = vi.fn();
    const { container } = render(
      <CampoArquivo rotulo="Escolher PDF" arquivos={[pdf]} onRemover={onRemover} onArquivos={onArquivos} />
    );
    const user = userEvent.setup();
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const clique = vi.spyOn(input, "click");
    await user.click(screen.getByRole("button", { name: "Escolher PDF" }));
    expect(clique).toHaveBeenCalled();
    await user.upload(input, pdf);
    expect(onArquivos).toHaveBeenCalledWith([pdf]);
    expect(screen.getByText("planta.pdf")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remover planta.pdf" }));
    expect(onRemover).toHaveBeenCalledWith(0);
  });

  it("ocupado, não abre o seletor", () => {
    render(<CampoArquivo rotulo="Escolher PDF" ocupado onArquivos={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Escolher PDF" })).toBeDisabled();
  });
});
