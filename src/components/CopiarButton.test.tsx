import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CopiarButton } from "./CopiarButton";

describe("CopiarButton", () => {
  it("copia o texto e mostra 'Copiado' no próprio botão, sem toast", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<CopiarButton texto="https://app.test/x" rotulo="Copiar link" />);
    await user.click(screen.getByRole("button", { name: "Copiar link" }));
    expect(writeText).toHaveBeenCalledWith("https://app.test/x");
    await waitFor(() => expect(screen.getByRole("button", { name: "Copiado" })).toBeInTheDocument());
  });

  it("no modo só-ícone troca o nome acessível para 'Copiado'", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    render(<CopiarButton texto="abc" rotulo="Copiar código" somenteIcone />);
    await user.click(screen.getByRole("button", { name: "Copiar código" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Copiado" })).toBeInTheDocument());
  });
});
