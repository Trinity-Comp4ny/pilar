/**
 * Tudo do PostHog que só interessa depois de ligar a medição: configuração, limpeza de cada
 * evento e o rótulo do botão clicado. Vem por import dinâmico (analytics.ts), junto do SDK,
 * para não pesar no carregamento inicial.
 *
 * Privacidade: nenhum texto da tela sai daqui, só rótulo que está escrito no código
 * (`virtual:rotulos-ui`). Nome de cliente, projeto ou pessoa vira FORA_DO_CATALOGO.
 */
import posthog, { type CaptureResult, type PostHog, type PostHogConfig, type Properties } from "posthog-js";
import rotulos from "virtual:rotulos-ui";
import { routeToModule } from "./modules";
import { rotaSemIds } from "./rotaSemIds";
import { CHAVES_SENSIVEIS_ANALYTICS, scrubString } from "./scrubTelemetry";

const FORA_DO_CATALOGO = "(fora do catálogo)";

/** "Excluir (3)", "Filtros 2" e "Salvar " contam como o rótulo escrito no código. */
const normalizar = (texto: string) =>
  texto
    .replace(/\s+/g, " ")
    .replace(/\s*\(?\d+\)?\s*$/, "")
    .trim()
    .toLowerCase();

const catalogo = new Map(rotulos.map((r) => [normalizar(r), r]));

/** O rótulo como está no código, ou null quando o texto pode ser dado do usuário. */
export function rotuloSeguro(texto: string | null | undefined): string | null {
  return (texto && catalogo.get(normalizar(texto))) || null;
}

// ---------------------------------------------------------------------------
// Limpeza de cada evento
// ---------------------------------------------------------------------------

/** Parâmetros de URL que dizem onde a pessoa está, sem dizer o que ela digitou. */
const PARAMETROS_MANTIDOS = /^(tab|aba|new|view|utm_\w+)$/;

function limparUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const nome of [...u.searchParams.keys()]) {
      if (!PARAMETROS_MANTIDOS.test(nome)) u.searchParams.delete(nome);
    }
    // O hash carrega token (login do Supabase, link público de proposta): sai inteiro.
    return u.origin + rotaSemIds(u.pathname) + u.search;
  } catch {
    return "[url]";
  }
}

function limparValor(valor: unknown, nivel = 0): unknown {
  if (typeof valor === "string") {
    const texto = /^https?:\/\//.test(valor) ? limparUrl(valor) : valor.startsWith("/") ? rotaSemIds(valor) : valor;
    return scrubString(texto, true);
  }
  if (valor === null || typeof valor !== "object" || valor instanceof Date) return valor;
  if (nivel > 5) return "[max depth]";
  if (Array.isArray(valor)) return valor.map((v) => limparValor(v, nivel + 1));
  return Object.fromEntries(
    Object.entries(valor).map(([k, v]) => [
      k,
      // Chave com "$" é do próprio SDK; o resto passa pela lista de nomes sensíveis.
      !k.startsWith("$") && CHAVES_SENSIVEIS_ANALYTICS.test(k) ? "***" : limparValor(v, nivel + 1),
    ])
  );
}

/**
 * Propriedades que o PostHog usa para receber o evento. Mascarar qualquer uma descarta ou
 * corrompe o evento: foi o que deixou o app inteiro sem eventos até 12/2026 (`token`, a chave
 * pública do projeto, casava com a lista de nomes sensíveis e saía como "***").
 */
const DO_TRANSPORTE = ["token", "distinct_id", "$device_id", "$user_id", "$anon_distinct_id"] as const;

export function limparEvento(evento: CaptureResult | null): CaptureResult | null {
  // Gravação: o próprio gravador mascara texto, campo e mídia. Mexer aqui corrompe o vídeo.
  if (!evento || evento.event === "$snapshot") return evento;

  const originais = evento.properties;
  const props = limparValor(originais) as Properties;
  for (const chave of DO_TRANSPORTE) {
    if (chave in originais) props[chave] = originais[chave];
  }
  // Título da aba pode ter nome de projeto ou de cliente.
  delete props.title;
  if ("rotulo" in props) props.rotulo = rotuloSeguro(originais.rotulo) ?? FORA_DO_CATALOGO;

  // Tela e módulo em todo evento: sem isto o clique de raiva não dizia onde aconteceu.
  props.path = rotaSemIds(window.location.pathname);
  props.modulo = routeToModule(window.location.pathname);

  return {
    ...evento,
    properties: props,
    ...(evento.$set ? { $set: limparValor(evento.$set) as Properties } : {}),
    ...(evento.$set_once ? { $set_once: limparValor(evento.$set_once) as Properties } : {}),
  };
}

// ---------------------------------------------------------------------------
// Qual botão foi clicado
// ---------------------------------------------------------------------------

const CLICAVEL = 'button, a, summary, label, [role="button"], [role="menuitem"], [role="tab"], [role="option"]';

function regiaoDe(el: Element): string {
  if (el.closest('[role="dialog"], [role="alertdialog"]')) return "modal";
  if (el.closest('[role="menu"], [role="listbox"]')) return "lista_suspensa";
  if (el.closest("nav, aside")) return "menu";
  if (el.closest("header")) return "cabecalho";
  if (el.closest("table")) return "tabela";
  return "conteudo";
}

/**
 * Anota no elemento o que o PostHog deve mandar no clique (`data-ph-capture-attribute-*`,
 * recurso do SDK). Vale para clique normal, clique de raiva e clique morto. Roda na fase de
 * captura da janela, antes do ouvinte do SDK, que fica no documento.
 */
export function anotarClique(evento: Event) {
  const alvo = evento.target;
  if (!(alvo instanceof Element)) return;
  const clicavel = alvo.closest(CLICAVEL);
  const el = clicavel ?? alvo;
  const rotulo =
    rotuloSeguro(el.getAttribute("aria-label")) ??
    rotuloSeguro(el.getAttribute("title")) ??
    // Alvo solto pode ser a página toda: só lê texto de elemento sem filhos.
    (clicavel || el.childElementCount === 0 ? rotuloSeguro(el.textContent) : null);
  el.setAttribute("data-ph-capture-attribute-botao", rotulo ?? FORA_DO_CATALOGO);
  el.setAttribute("data-ph-capture-attribute-regiao", regiaoDe(el));
  el.setAttribute("data-ph-capture-attribute-clicavel", clicavel ? "sim" : "nao");
}

// ---------------------------------------------------------------------------

export function configPosthog(host: string): Partial<PostHogConfig> {
  return {
    api_host: host,
    // Uma visita por troca de tela, contada pelo próprio SDK (com tempo e rolagem da tela anterior).
    capture_pageview: "history_change",
    capture_pageleave: true,
    // Só cliques, sem texto nem atributo: o rótulo seguro vem de `anotarClique`.
    autocapture: { dom_event_allowlist: ["click"] },
    mask_all_text: true,
    mask_all_element_attributes: true,
    rageclick: true,
    capture_dead_clicks: true,
    capture_performance: { web_vitals: true },
    capture_heatmaps: false,
    person_profiles: "identified_only",
    // Replay só liga com a medição ligada (analytics.ts) E com o replay ligado no projeto
    // PostHog. Tudo mascarado: o vídeo mostra layout, cliques e navegação, nunca texto, campo
    // ou imagem (docs/ROPA.md, item 11), mesmo padrão do replay do Sentry (OPCOES_REPLAY).
    disable_session_recording: false,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "*",
      blockSelector: "img, video, canvas, iframe",
    },
    before_send: limparEvento,
  };
}

export function iniciarPosthog(chave: string, host: string): PostHog {
  // Mesma função sempre: revogar e aceitar de novo não duplica o ouvinte.
  window.addEventListener("click", anotarClique, true);
  posthog.init(chave, configPosthog(host));
  return posthog;
}

export { posthog };
