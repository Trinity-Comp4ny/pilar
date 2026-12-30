import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { trackCta } from "../analytics";
import { PERGUNTA_IA } from "../lib/perguntaIa";
import { PergunteIa } from "./PergunteIa";

vi.mock("../analytics", () => ({ trackCta: vi.fn() }));

describe("PergunteIa", () => {
  it.each([
    ["ChatGPT", "https://chatgpt.com/?q=", "perguntar_chatgpt"],
    ["Claude", "https://claude.ai/new?q=", "perguntar_claude"],
  ])("abre o %s com a pergunta escrita e mede o clique", (nome, base, cta) => {
    render(<PergunteIa />);
    const link = screen.getByRole("link", { name: new RegExp(nome) });

    expect(link).toHaveAttribute("href", `${base}${encodeURIComponent(PERGUNTA_IA)}`);
    expect(link).toHaveAttribute("target", "_blank");
    fireEvent.click(link);
    expect(trackCta).toHaveBeenCalledWith(cta, "hero");
  });
});
