import { describe, expect, it } from "vitest";
import type { Lead } from "@/hooks/useLeads";
import { quandoCurto, situacaoDoLead } from "./proximoPasso";

const hoje = new Date(2026, 11, 14, 15, 0);
const lead = (extra: Partial<Lead> = {}) => ({ id: "l", nome: "A", status: "Novo", ...extra }) as Lead;

describe("situacaoDoLead", () => {
  it("diz quando em palavras curtas", () => {
    expect(quandoCurto("2026-12-14", hoje)).toBe("hoje");
    expect(quandoCurto("2026-12-15", hoje)).toBe("amanhã");
    expect(quandoCurto("2026-12-20", hoje)).toBe("20/12");
  });

  it("marca atrasado quando a data do passo passou", () => {
    const s = situacaoDoLead(lead({ proximo_passo: "Ligar", proximo_passo_em: "2026-12-10" }), undefined, hoje);
    expect(s).toEqual({ tom: "atrasado", texto: "Ligar", quando: "10/12" });
    expect(situacaoDoLead(lead({ proximo_passo: "Ligar" }), undefined, hoje)).toEqual({
      tom: "normal",
      texto: "Ligar",
    });
  });

  it("sem passo, avisa o lead parado pelo último registro", () => {
    expect(situacaoDoLead(lead(), "2026-12-02T12:00:00", hoje)?.texto).toBe("Sem contato há 12 dias");
    expect(situacaoDoLead(lead(), "2026-12-12T12:00:00", hoje)).toBeNull();
    expect(situacaoDoLead(lead(), undefined, hoje)).toBeNull();
  });

  it("não cobra lead ganho ou perdido", () => {
    expect(situacaoDoLead(lead({ status: "Ganho", proximo_passo: "x" }), undefined, hoje)).toBeNull();
  });
});
