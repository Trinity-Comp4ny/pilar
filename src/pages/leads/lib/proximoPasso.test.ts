import { describe, expect, it } from "vitest";
import type { Lead } from "@/hooks/useLeads";
import { quandoCurto, situacaoDoLead, sugestaoDoLead } from "./proximoPasso";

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

describe("sugestaoDoLead", () => {
  const ultima = { texto: "Pediu retorno", ocorrido_em: "2026-12-02T12:00:00" };

  it("sugere o próximo dia útil e diz de onde veio", () => {
    expect(sugestaoDoLead(lead(), ultima, hoje)).toEqual({
      passo: "Ligar para retomar",
      em: "2026-12-15",
      porque: "Último registro em 02/12/2026: Pediu retorno",
    });
    // Sexta 18/12: o próximo dia útil é segunda.
    expect(sugestaoDoLead(lead(), ultima, new Date(2026, 11, 18))?.em).toBe("2026-12-21");
    expect(sugestaoDoLead(lead({ created_at: "2026-11-01T12:00:00" }), undefined, hoje)?.porque).toMatch(/Nenhum/);
    expect(sugestaoDoLead(lead(), { ...ultima, texto: "a".repeat(120) }, hoje)?.porque).toMatch(/a\.\.\.$/);
  });

  it("não sugere para lead em dia, com passo ou recém dispensado", () => {
    expect(sugestaoDoLead(lead(), { ...ultima, ocorrido_em: "2026-12-12T12:00:00" }, hoje)).toBeNull();
    expect(sugestaoDoLead(lead({ proximo_passo: "Visita" }), ultima, hoje)).toBeNull();
    expect(sugestaoDoLead(lead({ sugestao_dispensada_em: "2026-12-10T12:00:00" }), ultima, hoje)).toBeNull();
    expect(sugestaoDoLead(lead({ sugestao_dispensada_em: "2026-12-04T12:00:00" }), ultima, hoje)).not.toBeNull();
  });
});
