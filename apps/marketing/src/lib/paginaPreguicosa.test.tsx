import { Suspense, type ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvisoPaginaNaoAbriu, LimiteDaRota } from "../components/LimiteDaRota";
import { carregarPagina, paginaPreguicosa } from "./paginaPreguicosa";

const reload = vi.fn();
const locationOriginal = window.location;
const sumiu = () => Promise.reject(new TypeError("Failed to fetch dynamically imported module: /assets/Faq-x.js"));

beforeEach(() => {
  reload.mockClear();
  sessionStorage.clear();
  Object.defineProperty(window, "location", { value: { ...locationOriginal, reload }, configurable: true });
});
afterEach(() => {
  Object.defineProperty(window, "location", { value: locationOriginal, configurable: true });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("página da landing cujo arquivo sumiu depois de publicar", () => {
  it("recarrega uma vez e, se repetir, deixa o erro subir", async () => {
    void carregarPagina(sumiu);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));

    await expect(carregarPagina(sumiu)).rejects.toThrow(/dynamically imported/);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("erro de código não recarrega", async () => {
    await expect(carregarPagina(() => Promise.reject(new Error("bug na página")))).rejects.toThrow("bug na página");
    expect(reload).not.toHaveBeenCalled();
  });

  it("sem conserto pela recarga, mostra o aviso e avisa o monitoramento", async () => {
    sessionStorage.setItem("pilar:stale-chunk-reload", String(Date.now()));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const Pagina = paginaPreguicosa(sumiu);

    const tela = (rota: string, miolo: ReactNode) => (
      <LimiteDaRota rota={rota} fallback={<AvisoPaginaNaoAbriu />}>
        <Suspense fallback={null}>{miolo}</Suspense>
      </LimiteDaRota>
    );
    const { rerender } = render(tela("/faq", <Pagina />));

    expect(await screen.findByRole("alert")).toHaveTextContent("Esta página não abriu");
    expect(screen.getByRole("button", { name: "Recarregar a página" })).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledTimes(1);

    rerender(tela("/planos", <p>Planos</p>));
    expect(screen.getByText("Planos")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
