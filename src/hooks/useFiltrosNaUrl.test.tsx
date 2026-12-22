import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useFiltrosNaUrl } from "./useFiltrosNaUrl";

const PADRAO = { q: "", origem: "all", ordem: "nome" };

function montar(inicial: string, opcoes?: Parameters<typeof useFiltrosNaUrl<typeof PADRAO>>[1]) {
  return renderHook(
    () => {
      const [filtros, mudar] = useFiltrosNaUrl(PADRAO, opcoes);
      return { filtros, mudar, busca: useLocation().search };
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[inicial]}>{children}</MemoryRouter>
      ),
    }
  );
}

describe("useFiltrosNaUrl", () => {
  it("lê do endereço e usa o padrão no que não veio", () => {
    const { result } = montar("/x?origem=Site");
    expect(result.current.filtros).toEqual({ q: "", origem: "Site", ordem: "nome" });
  });

  it("grava só o que saiu do padrão e mantém os outros params", () => {
    const { result } = montar("/x?v=lista");
    act(() => result.current.mudar({ q: "ana", origem: "Site" }));
    expect(new URLSearchParams(result.current.busca).toString()).toBe("v=lista&q=ana&origem=Site");
    act(() => result.current.mudar({ q: "", origem: "all" }));
    expect(result.current.busca).toBe("?v=lista");
  });

  it("valor desconhecido no endereço cai no padrão", () => {
    const { result } = montar("/x?ordem=senha", { validos: { ordem: ["nome", "data"] } });
    expect(result.current.filtros.ordem).toBe("nome");
    expect(result.current.busca).toBe("");
  });

  it.each(["ana@x.com", "123.456.789-00", "(11) 98765-4321"])("não leva %s para o endereço, mas filtra", (q) => {
    const { result } = montar("/x");
    act(() => result.current.mudar({ q }));
    expect(result.current.filtros.q).toBe(q);
    expect(result.current.busca).toBe("");
  });

  it("inativo não mexe na URL", () => {
    const { result } = montar("/x/1", { ativo: false });
    act(() => result.current.mudar({ origem: "Site" }));
    expect(result.current.busca).toBe("");
  });
});
