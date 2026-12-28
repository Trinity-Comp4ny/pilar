import { describe, expect, it } from "vitest";
import type { DisciplinaComentario } from "@/types/projetos";
import type { ProjetoTimelineEvento } from "../hooks/useProjetoTimeline";
import { comentariosDoPeriodo, montarLinhaDoTempo, RECORTES, TIPO_LABEL, tiposDoRecorte } from "./linhaDoTempo";

const evento = (ocorridoEm: string) => ({ ocorridoEm, tipo: "visita" }) as ProjetoTimelineEvento;
const comentario = (data: string) => ({ id: data, data, texto: "", autor: "" }) as DisciplinaComentario;

describe("linha do tempo do projeto", () => {
  it("todo tipo de registro cai em um recorte, e em um só", () => {
    const nos = RECORTES.flatMap((r) => tiposDoRecorte(r.value) ?? []);
    expect(nos.sort()).toEqual(Object.keys(TIPO_LABEL).sort());
    expect(tiposDoRecorte("tudo")).toBeUndefined();
    expect(tiposDoRecorte("cliente")).toContain("portal_entrega_aprovada");
    expect(tiposDoRecorte("aditivos")).toContain("escopo_alterado");
  });

  it("com página anterior por carregar, o comentário mais velho espera a vez dele", () => {
    const eventos = [evento("2026-05-10T12:00:00Z"), evento("2026-05-05T12:00:00Z")];
    const comentarios = [comentario("2026-05-07T09:00:00-03:00"), comentario("2026-05-01T12:00:00Z")];
    expect(montarLinhaDoTempo(eventos, comentarios, true).map((i) => i.quando)).toEqual([
      "2026-05-10T12:00:00Z",
      "2026-05-07T09:00:00-03:00",
      "2026-05-05T12:00:00Z",
    ]);
    expect(montarLinhaDoTempo(eventos, comentarios, false)).toHaveLength(4);
  });

  it("o período dos comentários é o dia inteiro no horário de Brasília", () => {
    const lista = [
      comentario("2026-05-01T02:59:00Z"),
      comentario("2026-05-01T03:00:00Z"),
      comentario("2026-05-03T02:59:00Z"),
    ];
    expect(comentariosDoPeriodo(lista, "2026-05-01", "2026-05-02").map((c) => c.id)).toEqual([
      "2026-05-01T03:00:00Z",
      "2026-05-03T02:59:00Z",
    ]);
    expect(comentariosDoPeriodo(lista)).toHaveLength(3);
  });
});
