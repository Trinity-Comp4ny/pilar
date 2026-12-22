import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { otimista, semOItem } from "./otimista";

const aviso = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: aviso } }));

const registrar = vi.hoisted(() => vi.fn());
vi.mock("@/lib/falhaDeQuery", () => ({ registrarFalhaDeAcao: registrar }));

let qc: QueryClient;
beforeEach(() => {
  aviso.mockClear();
  qc = new QueryClient();
  qc.setQueryData(["clientes"], [{ id: "a" }, { id: "b" }]);
  qc.setQueryData(["clientes", "origens"], ["Indicação"]);
  qc.setQueryData(["clientes", "resumo"], new Map([["b", { projetos: 1 }]]));
  qc.setQueryData(["clientes", "filtro"], [{ id: "b" }]);
  qc.setQueryData(["obras"], [{ id: "a" }]);
});

describe("otimista", () => {
  it("tira o item de toda lista sob a chave e deixa o resto em paz", async () => {
    await otimista<string>(qc, ["clientes"], semOItem).onMutate("b");
    expect(qc.getQueryData(["clientes"])).toEqual([{ id: "a" }]);
    expect(qc.getQueryData(["clientes", "filtro"])).toEqual([]);
    expect(qc.getQueryData(["clientes", "origens"])).toEqual(["Indicação"]);
    expect(qc.getQueryData(["clientes", "resumo"])).toEqual(new Map([["b", { projetos: 1 }]]));
    expect(qc.getQueryData(["obras"])).toEqual([{ id: "a" }]);
  });

  it("alcança a lista paginada, que vem dentro de um objeto", async () => {
    qc.setQueryData(["clientes", "lista", 0], { clientes: [{ id: "a" }, { id: "b" }], total: 2 });
    await otimista<string>(qc, ["clientes"], semOItem).onMutate("b");
    expect(qc.getQueryData(["clientes", "lista", 0])).toEqual({ clientes: [{ id: "a" }], total: 2 });
  });

  it("volta atrás na falha, avisa e confere com o servidor", async () => {
    const o = otimista<string>(qc, ["clientes"], semOItem, "Não foi possível excluir");
    const contexto = await o.onMutate("a");
    o.onError(new Error("rede"), "a", contexto);
    expect(qc.getQueryData(["clientes"])).toEqual([{ id: "a" }, { id: "b" }]);
    expect(qc.getQueryState(["clientes"])?.isInvalidated).toBe(true);
    expect(aviso).toHaveBeenCalledWith("Não foi possível excluir", { description: "Tente de novo." });
    expect(registrar).toHaveBeenCalledWith(expect.any(Error), "a");
  });

  it("altera o item e aceita chave que depende da ação", async () => {
    qc.setQueryData(["check", "d1"], [{ id: "i", concluido: false }]);
    const o = otimista<{ id: string; d: string }, { id: string; concluido: boolean }>(
      qc,
      ({ d }) => ["check", d],
      (i, { id }) => (i.id === id ? { ...i, concluido: true } : i)
    );
    await o.onMutate({ id: "i", d: "d1" });
    expect(qc.getQueryData(["check", "d1"])).toEqual([{ id: "i", concluido: true }]);
  });
});
