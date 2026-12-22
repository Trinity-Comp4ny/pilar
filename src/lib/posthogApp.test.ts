import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CaptureResult } from "posthog-js";

vi.mock("posthog-js", () => ({ default: { init: vi.fn() } }));
vi.mock("virtual:rotulos-ui", () => ({ default: ["Novo projeto", "Excluir", "Fechar", "Nenhum cliente ainda"] }));

import { anotarClique, configPosthog, limparEvento, rotuloSeguro } from "./posthogApp";

const ID = "11111111-2222-3333-4444-555555555555";
const evento = (properties: Record<string, unknown>, extra: Partial<CaptureResult> = {}) =>
  limparEvento({ uuid: "u", event: "$autocapture", properties, ...extra } as CaptureResult)!;

beforeEach(() => {
  window.history.replaceState(null, "", `/projetos/${ID}`);
  document.body.innerHTML = "";
});

describe("limparEvento", () => {
  it("preserva o que o PostHog precisa para aceitar o evento", () => {
    // Regressão de 12/2026: `token` casava com a lista de nomes sensíveis, saía como "***" e o
    // PostHog descartava todos os eventos do app. O id só com números virava "[CEP]-2222-...".
    const { properties } = evento({ token: "phc_chave", distinct_id: ID, $device_id: ID, $user_id: ID });
    expect(properties).toMatchObject({ token: "phc_chave", distinct_id: ID, $device_id: ID, $user_id: ID });
  });

  it("segue mascarando dado sensível nosso, inclusive em $set e $set_once", () => {
    const r = evento(
      { senha: "x", access_token: "y", nota: "CPF 123.456.789-00, ana@x.com.br" },
      { $set: { email: "ana@x.com.br", role: "admin" }, $set_once: { $initial_current_url: "https://a.com/#t=1" } }
    );
    expect(r.properties).toMatchObject({ senha: "***", access_token: "***", nota: "CPF [CPF], [EMAIL]" });
    expect(r.$set).toEqual({ email: "***", role: "admin" });
    expect(r.$set_once).toEqual({ $initial_current_url: "https://a.com/" });
  });

  it("tira id, busca e token da URL, e guarda a aba", () => {
    const { properties } = evento({
      $current_url: `https://app.pilarsoft.com.br/projetos/${ID}?tab=escopo&q=Maria#access_token=abc`,
      $pathname: `/projetos/${ID}`,
      title: "Residência Silva | Pilar",
    });
    expect(properties.$current_url).toBe("https://app.pilarsoft.com.br/projetos/:id?tab=escopo");
    expect(properties.$pathname).toBe("/projetos/:id");
    expect(properties).not.toHaveProperty("title");
  });

  it("põe tela e módulo em todo evento", () => {
    expect(evento({}).properties).toMatchObject({ path: "/projetos/:id", modulo: "projetos" });
  });

  it("rótulo que não está no código não sai", () => {
    expect(evento({ rotulo: "Nenhum cliente ainda" }).properties.rotulo).toBe("Nenhum cliente ainda");
    expect(evento({ rotulo: "Editar Residência Silva" }).properties.rotulo).toBe("(fora do catálogo)");
  });

  it("não toca na gravação de tela", () => {
    const snapshot = {
      uuid: "u",
      event: "$snapshot",
      properties: { $snapshot_data: [{}] },
    } as unknown as CaptureResult;
    expect(limparEvento(snapshot)).toBe(snapshot);
  });
});

describe("rotuloSeguro", () => {
  it("aceita contagem no fim e recusa texto do usuário", () => {
    expect(rotuloSeguro("  Excluir (3) ")).toBe("Excluir");
    expect(rotuloSeguro("Residência Silva")).toBeNull();
    expect(rotuloSeguro("")).toBeNull();
  });
});

describe("anotarClique", () => {
  function clicar(html: string, seletor: string) {
    document.body.innerHTML = html;
    document.querySelector(seletor)!.addEventListener("click", anotarClique);
    document.querySelector<HTMLElement>(seletor)!.click();
    const el = document.querySelector("[data-ph-capture-attribute-botao]")!;
    const ler = (n: string) => el.getAttribute(`data-ph-capture-attribute-${n}`);
    return { botao: ler("botao"), regiao: ler("regiao"), clicavel: ler("clicavel") };
  }

  it("diz qual botão e em que parte da tela, mesmo clicando no ícone dentro dele", () => {
    expect(clicar("<header><button><i></i>Novo projeto</button></header>", "i")).toEqual({
      botao: "Novo projeto",
      regiao: "cabecalho",
      clicavel: "sim",
    });
    expect(clicar('<div role="dialog"><button aria-label="Fechar">x</button></div>', "button")).toMatchObject({
      botao: "Fechar",
      regiao: "modal",
    });
  });

  it("nome de cliente num botão vira 'fora do catálogo'", () => {
    expect(clicar("<nav><a>Residência Silva</a></nav>", "a")).toMatchObject({
      botao: "(fora do catálogo)",
      regiao: "menu",
    });
  });

  it("clique em algo que não é botão é marcado", () => {
    expect(clicar("<p>Novo projeto</p>", "p")).toMatchObject({ botao: "Novo projeto", clicavel: "nao" });
  });
});

it("a configuração mede clique sem texto nem atributo e grava tudo mascarado", () => {
  expect(configPosthog("https://us.i.posthog.com")).toMatchObject({
    capture_pageview: "history_change",
    mask_all_text: true,
    mask_all_element_attributes: true,
    session_recording: { maskAllInputs: true, maskTextSelector: "*" },
    before_send: limparEvento,
  });
});
