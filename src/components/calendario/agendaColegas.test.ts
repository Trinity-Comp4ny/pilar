import { describe, expect, it } from "vitest";
import { type ColegaSelecionado, PALETA_COLEGAS, buildEventosColegas, proximaCor } from "./agendaColegas";

const ana: ColegaSelecionado = { usuarioId: "u1", nome: "Ana Souza", cor: 0, visivel: true };
const bia: ColegaSelecionado = { usuarioId: "u2", nome: "Bia Lima", cor: 1, visivel: false };

describe("agendaColegas", () => {
  it("escolhe a primeira cor livre e roda quando acabam", () => {
    expect(proximaCor([])).toBe(0);
    expect(proximaCor([ana])).toBe(1);
    const todas = PALETA_COLEGAS.map((_, i) => ({ ...ana, usuarioId: `x${i}`, cor: i }));
    expect(proximaCor(todas)).toBe(0);
  });

  it("monta eventos só dos colegas visíveis, na cor da pessoa e somente leitura", () => {
    const eventos = [
      {
        id: "e1",
        usuarioId: "u1",
        titulo: "Ocupado",
        inicio: "2026-12-02T12:00:00.000Z",
        fim: "2026-12-02T13:00:00.000Z",
        diaInteiro: false,
      },
      {
        id: "e2",
        usuarioId: "u2",
        titulo: "Oculto",
        inicio: "2026-12-02T12:00:00.000Z",
        fim: "2026-12-02T13:00:00.000Z",
        diaInteiro: false,
      },
      {
        id: "e3",
        usuarioId: "u1",
        titulo: "Feriado",
        inicio: "2026-12-04T03:00:00.000Z",
        fim: "2026-12-05T03:00:00.000Z",
        diaInteiro: true,
      },
    ];
    const out = buildEventosColegas(eventos, [ana, bia]);
    expect(out).toHaveLength(2);
    expect(out[0].titulo).toBe("Ana: Ocupado");
    expect(out[0].colega?.classe).toBe(PALETA_COLEGAS[0].classe);
    expect(out[0].inicio).toBeDefined();
    expect(out[1].inicio).toBeUndefined(); // dia inteiro vai para a faixa "dia todo"
  });
});
