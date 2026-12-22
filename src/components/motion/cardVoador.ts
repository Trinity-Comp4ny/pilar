import { useCallback, useEffect, useLayoutEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { dispensarFade, reduzMovimento } from "@/components/motion/useRouteEnter";

/**
 * O card da lista vira o cabeçalho do detalhe (ADR 0069, regra 21). O nome sai de onde foi
 * clicado e pousa no título da página; o fundo do card abre até a faixa do cabeçalho e some.
 * Na volta, o card que estava aberto se acomoda no lugar, para a pessoa se achar na lista.
 *
 * Na lista: o texto do nome leva `data-voa={id}`, o clique usa `useAbrirCard` (ou `decolar`), a volta usa
 * `useAcomodar`. No detalhe: `usePouso(id)`, e `useNomeDaLista` enquanto o dado carrega.
 * Sem origem registrada (link direto, recarga), nada anima.
 */
const VALIDADE = 1500; // Código da página demorou mais que isso: o voo já não ligaria as duas telas.
const DURACAO = 340;
const CURVA = "cubic-bezier(0.22, 1, 0.36, 1)";

type Voo = { id: string; quando: number; nome: DOMRect; corpo: number; card?: DOMRect };
let voo: Voo | null = null;
let aberto: string | null = null;

// O quadro existe duas vezes na página (desktop e celular), um deles escondido: vale o visível.
const alvo = (id: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-voa="${CSS.escape(id)}"]`)].find(
    (el) => el.getClientRects().length
  );
const cardDe = (el: HTMLElement) => el.closest<HTMLElement>("[data-card], [data-linha]");
const corpoDe = (el: Element) => parseFloat(getComputedStyle(el).fontSize) || 16;

/** Na lista, quando o card é um `Link`: no `onClick`, com `state={{ nome }}` no próprio link. */
export function decolar(id: string) {
  const nome = alvo(id);
  if (!nome || reduzMovimento()) return;
  voo = {
    id,
    quando: performance.now(),
    nome: nome.getBoundingClientRect(),
    corpo: corpoDe(nome),
    card: cardDe(nome)?.getBoundingClientRect(),
  };
}

/** Na lista: abre o detalhe levando o nome do card junto. */
export function useAbrirCard() {
  const navigate = useNavigate();
  return useCallback(
    (rota: string, id: string, nome: string) => {
      decolar(id);
      navigate(rota, { state: { nome } });
    },
    [navigate]
  );
}

/** Na lista: o detalhe é o próximo clique provável, então o código dele já fica baixado. */
export function useAdiantarDetalhe(carregar: () => Promise<unknown>) {
  useEffect(() => {
    const id = window.setTimeout(() => void carregar(), 1500);
    return () => window.clearTimeout(id);
  }, [carregar]);
}

/** No detalhe: vindo da lista, o nome já é conhecido e o cabeçalho aparece antes de o dado chegar. */
export function useNomeDaLista(): string | undefined {
  return (useLocation().state as { nome?: string } | null)?.nome;
}

/** No detalhe: o título da página recebe o nome que saiu da lista. */
export function usePouso(id: string | undefined) {
  useLayoutEffect(() => {
    if (!id) return;
    aberto = id;
    const origem = voo;
    voo = null;
    if (!origem || origem.id !== id || performance.now() - origem.quando > VALIDADE) return;
    const titulo = document.querySelector<HTMLElement>('h1[aria-current="page"]');
    if (!titulo?.animate) return;

    dispensarFade();
    const fim = titulo.getBoundingClientRect();
    const escala = origem.corpo / corpoDe(titulo);
    titulo.animate(
      [
        {
          // Na frente dos atalhos do módulo, que o nome atravessa no celular.
          zIndex: 1,
          transformOrigin: "0 0",
          transform: `translate(${origem.nome.left - fim.left}px, ${origem.nome.top - fim.top}px) scale(${escala})`,
        },
        { zIndex: 1, transformOrigin: "0 0", transform: "none" },
      ],
      { duration: DURACAO, easing: CURVA }
    );

    const faixa = titulo.closest<HTMLElement>("[data-cabecalho]");
    // As abas do detalhe entram depois que o nome passa por elas; os atalhos do módulo já estavam lá.
    [...(faixa?.children ?? [])].slice(1).forEach((linha) => {
      if (linha.matches("[data-atalhos-modulo]")) return;
      linha.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: DURACAO });
    });
    if (!origem.card || !faixa) return;
    const destino = faixa.getBoundingClientRect();
    const fundo = document.createElement("div");
    fundo.setAttribute("aria-hidden", "true");
    // Atrás do texto e na frente do conteúdo: a faixa já é uma camada própria (sticky, z-20).
    fundo.className = "pointer-events-none fixed -z-10 rounded-lg border border-border bg-surface-card shadow-md";
    faixa.append(fundo);
    const caixa = (r: DOMRect) => ({
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    });
    // Uma vez só e num bloco vazio: medida real, para o canto não deformar com a escala.
    fundo.animate(
      [
        { ...caixa(origem.card), opacity: 1 },
        { ...caixa(destino), opacity: 0 },
      ],
      { duration: DURACAO, easing: CURVA, fill: "both" }
    ).onfinish = () => fundo.remove();
    return () => fundo.remove();
  }, [id]);
}

/** Na lista: ao voltar do detalhe, o card aberto se acomoda. `pronta` = os cards já estão na tela. */
export function useAcomodar(pronta: boolean) {
  useLayoutEffect(() => {
    if (!pronta || !aberto) return;
    const nome = alvo(aberto);
    aberto = null;
    if (!nome || reduzMovimento()) return;
    (cardDe(nome) ?? nome).animate?.(
      [
        { scale: "0.97", boxShadow: "0 0 0 3px hsl(var(--brand-accent) / 0.55)" },
        { scale: "1", boxShadow: "0 0 0 3px hsl(var(--brand-accent) / 0)" },
      ],
      { duration: 380, easing: CURVA }
    );
  }, [pronta]);
}
