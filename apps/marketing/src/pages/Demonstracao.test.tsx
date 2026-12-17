import { act } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prepararAmbiente, renderNaRota } from "../test/ambiente";
import { Demonstracao } from "./Demonstracao";

const { trackCta } = vi.hoisted(() => ({ trackCta: vi.fn() }));
vi.mock("../analytics", () => ({ trackCta, applyCookieConsent: vi.fn(), initAnalytics: vi.fn() }));

beforeAll(() => prepararAmbiente());
beforeEach(() => trackCta.mockClear());

function mensagem(origin: string, event: string) {
  act(() => {
    window.dispatchEvent(new MessageEvent("message", { origin, data: { event } }));
  });
}

describe("página /demonstracao", () => {
  it("conta o agendamento confirmado uma vez, só com a mensagem do Calendly", () => {
    renderNaRota(<Demonstracao />, "/demonstracao");

    mensagem("https://calendly.com", "calendly.page_height");
    mensagem("https://outro-site.example", "calendly.event_scheduled");
    expect(trackCta).not.toHaveBeenCalled();

    mensagem("https://calendly.com", "calendly.event_scheduled");
    mensagem("https://calendly.com", "calendly.event_scheduled");
    expect(trackCta).toHaveBeenCalledTimes(1);
    expect(trackCta).toHaveBeenCalledWith("agendamento_confirmado", "demonstracao");
  });
});
