import { useCallback, useEffect, useRef, type SyntheticEvent } from "react";

/**
 * Sabe se o formulário tem algo que se perderia ao fechar, sem cada tela precisar declarar estado.
 *
 * Na primeira interação (antes de o valor mudar) tira uma foto dos controles; ao fechar, compara.
 * Cobre campo nativo e também o que não dispara `change` (data, combobox, botões de escolha).
 * Digitar e desfazer volta a ficar limpo. Dado que chega do servidor antes do primeiro toque não conta.
 */
const CONTROLES =
  "input, textarea, select, button, [contenteditable='true'], [role='radio'], [role='checkbox'], [role='switch']";
const ESTADOS_DE_ESCOLHA = ["checked", "unchecked", "on", "off"];
const APAGA_ITEM = /^(Remover|Excluir|Apagar)\b/i;

function ignorado(el: Element) {
  // Espelhos ocultos do Radix (Select, Checkbox), rodapé, abas e recolhíveis não são dado.
  if (el.getAttribute("aria-hidden") === "true") return true;
  if (el.closest("[data-rodape-formulario]")) return true;
  if (el.getAttribute("role") === "tab") return true;
  return (
    el.hasAttribute("aria-expanded") && !el.hasAttribute("aria-haspopup") && el.getAttribute("role") !== "combobox"
  );
}

function valorDe(el: Element): string {
  if (el instanceof HTMLInputElement) {
    return el.type === "checkbox" || el.type === "radio" ? String(el.checked) : el.value;
  }
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return el.value;
  if (el.getAttribute("contenteditable") === "true") return el.textContent ?? "";
  const estado = el.getAttribute("data-state") ?? "";
  const ehSeletor = el.hasAttribute("aria-haspopup") || el.getAttribute("role") === "combobox";
  return [
    el.getAttribute("aria-checked"),
    el.getAttribute("aria-pressed"),
    ESTADOS_DE_ESCOLHA.includes(estado) ? estado : "",
    ehSeletor ? el.textContent : el.getAttribute("class"),
  ].join("|");
}

export function useAlteracoesNaoSalvas(open: boolean) {
  const foto = useRef<Map<Element, string> | null>(null);
  const tocados = useRef(new Set<Element>());
  const semVolta = useRef(false);

  useEffect(() => {
    if (open) return;
    foto.current = null;
    tocados.current.clear();
    semVolta.current = false;
  }, [open]);

  const fotografar = useCallback((e: SyntheticEvent<HTMLFormElement>) => {
    if (foto.current) return;
    const controles = [...e.currentTarget.querySelectorAll(CONTROLES)].filter((el) => !ignorado(el));
    foto.current = new Map(controles.map((el) => [el, valorDe(el)]));
  }, []);

  const aoDigitar = useCallback((e: SyntheticEvent<HTMLFormElement>) => {
    const el = e.target as Element;
    // Conteúdo em portal (busca de um combobox) borbulha pelo React, mas não é campo deste formulário.
    if (!foto.current || !e.currentTarget.contains(el) || ignorado(el)) return;
    // Arquivo escolhido: a tela costuma zerar o input depois de ler, então não dá para comparar.
    if (el instanceof HTMLInputElement && el.type === "file") semVolta.current = true;
    tocados.current.add(el);
  }, []);

  const aoSoltarArquivo = useCallback(() => void (semVolta.current = true), []);

  const aoClicar = useCallback(
    (e: SyntheticEvent<HTMLFormElement>) => {
      fotografar(e);
      const botao = (e.target as Element).closest("button");
      // Tirar um item da lista some com o campo: não sobra o que comparar.
      if (botao && APAGA_ITEM.test(botao.getAttribute("aria-label") ?? botao.textContent ?? "")) {
        semVolta.current = true;
      }
    },
    [fotografar]
  );

  const mudou = useCallback(() => {
    if (semVolta.current) return true;
    const antes = foto.current;
    if (!antes) return false;
    for (const el of tocados.current) {
      if (!el.isConnected || antes.get(el) !== valorDe(el)) return true;
    }
    for (const [el, valor] of antes) {
      if (el.isConnected && valorDe(el) !== valor) return true;
    }
    return false;
  }, []);

  return {
    mudou,
    campos: {
      onPointerDownCapture: fotografar,
      onKeyDownCapture: fotografar,
      onClickCapture: aoClicar,
      onInput: aoDigitar,
      onDropCapture: aoSoltarArquivo,
    },
    aoMudar: aoDigitar,
  };
}
