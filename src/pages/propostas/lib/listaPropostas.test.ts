import { describe, expect, it } from "vitest";
import type { Proposta } from "@/hooks/usePropostas";
import { clienteViu, noSegmento, ordenarPropostas, proximoPasso, statusDaProposta } from "./listaPropostas";

const HOJE = "2026-12-14";
const p = (extra: Partial<Proposta> = {}) =>
  ({
    id: "1",
    titulo: "Gases",
    status: "enviada",
    validade: "2026-12-30",
    valor_proposto: 10,
    projeto_id: null,
    created_at: "2026-12-01",
    ...extra,
  }) as Proposta;

describe("situação e segmentos", () => {
  it("vence só enquanto está em aberto", () => {
    expect(statusDaProposta(p({ validade: "2026-12-01" }), HOJE)).toBe("expirada");
    expect(statusDaProposta(p({ validade: "2026-12-01", status: "aceita" }), HOJE)).toBe("aceita");
  });

  it("expirada continua entre as abertas; aceita e recusada não", () => {
    expect(noSegmento("expirada", "abertas")).toBe(true);
    expect(noSegmento("aceita", "abertas")).toBe(false);
    expect(noSegmento("recusada", "recusadas")).toBe(true);
    expect(noSegmento("aceita", "todas")).toBe(true);
  });
});

describe("próximo passo", () => {
  it("usa o combinado no lead e alerta quando atrasou", () => {
    const passo = proximoPasso(p({ lead_proximo_passo: "Retomar", lead_proximo_passo_em: "2026-12-10" }), HOJE);
    expect(passo).toEqual({ texto: "Retomar", quando: "2026-12-10", tom: "alerta" });
  });

  it("deriva da situação quando o lead não tem passo", () => {
    expect(proximoPasso(p({ status: "rascunho", valor_proposto: null }), HOJE).texto).toBe("Terminar valores");
    expect(proximoPasso(p({ status: "rascunho" }), HOJE).texto).toBe("Enviar ao cliente");
    expect(proximoPasso(p(), HOJE)).toEqual({ texto: "Vence", quando: "2026-12-30", tom: "normal" });
    expect(proximoPasso(p({ validade: null }), HOJE).texto).toBe("Aguardar resposta");
    expect(proximoPasso(p({ validade: "2026-12-01" }), HOJE).texto).toBe("Venceu");
    expect(proximoPasso(p({ status: "aceita" }), HOJE).texto).toBe("Converter em projeto");
    expect(proximoPasso(p({ status: "aceita", projeto_id: "x" }), HOJE).texto).toBe("Virou projeto");
    expect(proximoPasso(p({ status: "recusada" }), HOJE).texto).toBe("—");
  });
});

describe("retorno da proposta enviada", () => {
  const r = (extra: object = {}) => ({
    proposta_id: "1",
    enviada_em: "2026-12-09",
    contatos: 0,
    respondida_em: null,
    retorno_em: "2026-12-14",
    ...extra,
  });

  it("no dia vira o próximo passo; resposta encerra; depois da validade não vale", () => {
    expect(proximoPasso(p(), HOJE, r())).toEqual({ texto: "Retomar contato", quando: HOJE, tom: "alerta" });
    expect(proximoPasso(p(), HOJE, r({ retorno_em: "2026-12-18" })).tom).toBe("normal");
    expect(proximoPasso(p(), HOJE, r({ respondida_em: "2026-12-13", retorno_em: null })).texto).toBe(
      "Cliente respondeu"
    );
    expect(proximoPasso(p({ validade: "2026-12-15" }), HOJE, r({ retorno_em: "2026-12-18" })).texto).toBe("Vence");
  });

  it("retorno de hoje passa na frente de quem só tem validade", () => {
    const lista = [p({ id: "a" }), p({ id: "1" })];
    expect(ordenarPropostas(lista, "passo", HOJE, new Map([["1", r()]])).map((x) => x.id)).toEqual(["1", "a"]);
  });
});

describe("cliente viu", () => {
  const v = (ultima: string | null, link: string | null = "t") => ({
    proposta_id: "1",
    link_token: link,
    enviado_em: null,
    ultima_abertura_em: ultima,
  });

  it("separa sem link, não abriu e há quanto tempo abriu", () => {
    expect(clienteViu([], HOJE)).toBe("—");
    expect(clienteViu([v(null, null)], HOJE)).toBe("—");
    expect(clienteViu([v(null)], HOJE)).toBe("não abriu");
    expect(clienteViu([v("2026-12-14T12:00:00")], HOJE)).toBe("hoje");
    expect(clienteViu([v("2026-12-13T12:00:00")], HOJE)).toBe("ontem");
    expect(clienteViu([v("2026-12-09T12:00:00"), v("2026-12-11T12:00:00")], HOJE)).toBe("há 3 dias");
  });
});

describe("ordenação", () => {
  const lista = [
    p({ id: "a", status: "aceita", titulo: "A", valor_proposto: 50, created_at: "2026-12-03" }),
    p({ id: "b", validade: "2026-12-20", titulo: "C", created_at: "2026-12-02" }),
    p({ id: "c", validade: "2026-12-16", titulo: "B", valor_proposto: 90 }),
  ];
  const ids = (ordem: Parameters<typeof ordenarPropostas>[1]) => ordenarPropostas(lista, ordem, HOJE).map((x) => x.id);

  it("ordena por cada critério", () => {
    expect(ids("passo")).toEqual(["c", "b", "a"]);
    expect(ids("valor")).toEqual(["c", "a", "b"]);
    expect(ids("criacao")).toEqual(["a", "b", "c"]);
    expect(ids("validade")).toEqual(["c", "b", "a"]);
    expect(ids("titulo")).toEqual(["a", "c", "b"]);
  });
});
