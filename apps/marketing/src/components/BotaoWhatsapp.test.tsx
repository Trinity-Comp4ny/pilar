import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BotaoWhatsapp } from "./BotaoWhatsapp";
import { trackCta } from "../analytics";

vi.mock("../analytics", () => ({ trackCta: vi.fn() }));

describe("BotaoWhatsapp", () => {
  beforeEach(() => vi.mocked(trackCta).mockClear());

  it("abre a conversa em nova aba, com a saudação e o verde da marca", () => {
    render(<BotaoWhatsapp />);
    const link = screen.getByRole("link", { name: "Conversar com a Pilar pelo WhatsApp" });
    expect(link).toHaveAttribute("href", expect.stringContaining("https://wa.me/5514998781100?text="));
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.className).toContain("bg-brand");
  });

  it("registra o clique", () => {
    render(<BotaoWhatsapp />);
    fireEvent.click(screen.getByRole("link", { name: /WhatsApp/ }));
    expect(trackCta).toHaveBeenCalledWith("whatsapp", "botao_flutuante");
  });
});
