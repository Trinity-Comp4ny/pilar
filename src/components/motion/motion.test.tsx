import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { useLayoutEffect, useRef } from "react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { chaveDaTela, formaDaTela } from "./formaDaTela";
import { IconeCopiar } from "./IconeCopiar";
import { IndicadorDeslizante } from "./IndicadorDeslizante";
import { LOADER_DELAY_MS, PilarLoader } from "./PilarLoader";
import { routeSection, useRouteEnter } from "./useRouteEnter";

const ROOT = join(__dirname, "..", "..", "..");

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(tsx?)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

describe("varredura (ADR 0049 e 0069)", () => {
  it("transição de escala, giro ou deslocamento lista a propriedade certa", () => {
    // Tailwind 4: `scale-*` escreve em `scale`, não em `transform`. Com `transition-[transform]`
    // o botão afundava e voltava de uma vez, sem ninguém notar.
    const erradas = [join(ROOT, "src"), join(ROOT, "apps/marketing/src")]
      .flatMap(sourceFiles)
      .filter((file) => /transition-\[[^\]]*\btransform\b/.test(readFileSync(file, "utf8")));
    expect(erradas).toEqual([]);
  });

  it("modal centralizado não entra voando do canto", () => {
    // Receita do Tailwind 3: lá o `translate` do centro virava parte do `transform` da animação.
    // No 4 os dois se somam, e o modal nascia no canto superior esquerdo.
    const erradas = sourceFiles(join(ROOT, "src")).filter((file) =>
      /slide-(in-from|out-to)-(left-1\/2|top-\[48%\])/.test(readFileSync(file, "utf8"))
    );
    expect(erradas).toEqual([]);
  });

  it("nenhum spinner genérico sobra no app nem na landing", () => {
    const offenders = [join(ROOT, "src"), join(ROOT, "apps/marketing/src")]
      .flatMap(sourceFiles)
      .filter((file) => /\bLoader2\b|\banimate-spin\b/.test(readFileSync(file, "utf8")))
      .map((file) => file.replace(`${ROOT}/`, ""));
    expect(offenders).toEqual([]);
  });

  // PageLoader é para processo sem formato conhecido. Tela nova que carrega dado usa Esqueleto;
  // se for mesmo um processo (abrir convite, gerar prévia), entra aqui com o motivo.
  it("carregamento de dado usa esqueleto, não a marca", () => {
    const PROCESSOS = new Set([
      "src/components/MfaChallenge.tsx", // confere a sessão
      "src/components/fluxo/SincronizarFluxoDialog.tsx", // compara fluxo e cronograma
      "src/pages/NotFound.tsx", // decide para onde redirecionar
      "src/pages/checkout/index.tsx", // tela cheia antes do pagamento
      "src/pages/cliente/ClienteConvite.tsx", // valida o convite
      "src/pages/comprar-tokens/index.tsx", // confere a sessão e o pagamento
      "src/pages/oauth/Autorizar.tsx", // confere o pedido e volta ao app
      "src/pages/propostas/components/GerarPropostaDialog.tsx", // gera a prévia
      "src/pages/propostas/components/TemplatesManager.tsx", // monta a prévia
    ]);
    const usam = sourceFiles(join(ROOT, "src"))
      .filter((file) => /<PageLoader\b/.test(readFileSync(file, "utf8")))
      .map((file) => file.replace(`${ROOT}/`, ""));
    expect(usam.filter((file) => !PROCESSOS.has(file))).toEqual([]);
  });

  it("o boot do app e o da landing desenham a mesma marca", () => {
    const svg = (html: string) => html.match(/<div id="boot"[\s\S]*?<\/svg>/)?.[0];
    const app = svg(readFileSync(join(ROOT, "index.html"), "utf8"));
    expect(app).toBeTruthy();
    expect(svg(readFileSync(join(ROOT, "apps/marketing/index.html"), "utf8"))).toBe(app);
  });
});

describe("Button loading", () => {
  it("mostra a marca em espera, desabilita e avisa que está ocupado", () => {
    const { container } = render(<Button loading>Salvar proposta</Button>);
    const button = screen.getByRole("button", { name: /salvar proposta/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(container.querySelector(".pilar-mark--rhythm")).not.toBeNull();
  });
});

describe("PilarLoader", () => {
  afterEach(() => vi.useRealTimers());

  it("não aparece antes de 300ms e aparece depois", () => {
    vi.useFakeTimers();
    render(<PilarLoader />);
    const loader = screen.getByTestId("pilar-loader");
    expect(loader).toHaveAttribute("data-visible", "false");
    act(() => vi.advanceTimersByTime(LOADER_DELAY_MS - 1));
    expect(loader).toHaveAttribute("data-visible", "false");
    act(() => vi.advanceTimersByTime(1));
    expect(loader).toHaveAttribute("data-visible", "true");
  });

  it("reserva o espaço desde o primeiro render", () => {
    render(<PilarLoader size={40} />);
    expect(screen.getByTestId("pilar-loader")).toHaveStyle({ width: "40px", height: "34px" });
  });
});

describe("esqueleto da tela (ADR 0069)", () => {
  it("escolhe o formato pela rota", () => {
    expect(formaDaTela("/gestao/leads")).toBe("quadro");
    expect(formaDaTela("/gestao/clientes")).toBe("tabela");
    expect(formaDaTela("/gestao/clientes/6f9619ff-8b86-4d01-b42d-00cf4fc964ff")).toBe("detalhe");
    expect(formaDaTela("/rota-nova")).toBe("lista");
  });

  it("tela nova remonta; aba e item do mesmo módulo preservam o estado", () => {
    expect(chaveDaTela("/gestao/leads")).not.toBe(chaveDaTela("/gestao/clientes"));
    expect(chaveDaTela("/inicio")).not.toBe(chaveDaTela("/projetos"));
    expect(chaveDaTela("/projetos/cronograma")).toBe(chaveDaTela("/projetos"));
    expect(chaveDaTela("/gestao/propostas/nova")).toBe(chaveDaTela("/gestao/propostas/abc"));
  });
});

describe("IndicadorDeslizante", () => {
  const caixa = (left: number, width: number) =>
    ({ left, top: 0, width, height: 32, right: left + width, bottom: 32, x: left, y: 0 }) as DOMRect;
  const Grupo = ({ ativo }: { ativo: number }) => (
    <div data-testid="grupo">
      <IndicadorDeslizante />
      {[0, 1].map((i) => (
        <button key={i} data-pos={i} data-ativo={ativo === i} />
      ))}
    </div>
  );
  afterEach(() => vi.restoreAllMocks());

  it("sem medida, o item ativo fica com o próprio fundo", () => {
    render(<Grupo ativo={0} />);
    expect(screen.getByTestId("grupo")).not.toHaveAttribute("data-indicador");
  });

  it("vai direto na primeira vez e desliza na troca", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const pos = this.getAttribute("data-pos");
      return pos === null ? caixa(0, 200) : caixa(Number(pos) * 100, 80);
    });
    const { container, rerender } = render(<Grupo ativo={0} />);
    const marca = container.querySelector<HTMLElement>(".indicador-deslizante")!;
    expect(screen.getByTestId("grupo")).toHaveAttribute("data-indicador", "pronto");
    expect(marca).toHaveAttribute("data-desliza", "false");
    rerender(<Grupo ativo={1} />);
    await waitFor(() => expect(marca.style.transform).toMatch(/^translate\(100px/));
    expect(marca).toHaveAttribute("data-desliza", "true");
  });
});

describe("IconeCopiar", () => {
  it("troca o estado sem trocar os elementos", () => {
    const { container, rerender } = render(<IconeCopiar copiado={false} />);
    const icone = container.querySelector(".icone-copiar")!;
    rerender(<IconeCopiar copiado />);
    expect(container.querySelector(".icone-copiar")).toBe(icone);
    expect(icone).toHaveAttribute("data-copiado", "true");
  });
});

describe("navegação comum (T05)", () => {
  it("anima só ao trocar de módulo, não de aba", () => {
    expect(routeSection("/financeiro/fluxo")).toBe(routeSection("/financeiro/mensal"));
    expect(routeSection("/projetos")).not.toBe(routeSection("/financeiro"));
  });

  it("anima só opacidade: transform aqui deslocaria a página, que é position: fixed", () => {
    const animate = vi.fn();
    const Casca = () => {
      const ref = useRef<HTMLElement>(null);
      useRouteEnter(ref);
      const ir = useNavigate();
      useLayoutEffect(() => {
        if (ref.current) ref.current.animate = animate;
      }, []);
      return <main ref={ref} onClick={() => ir("/projetos")} />;
    };
    render(
      <MemoryRouter initialEntries={["/inicio"]}>
        <Casca />
      </MemoryRouter>
    );
    act(() => screen.getByRole("main").click());
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });
});
