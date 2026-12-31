import { useEffect, useRef, type RefObject } from "react";
import { haptico } from "@/lib/haptico";
import { reduzMovimento } from "@/components/motion/useRouteEnter";

/** Tempo segurando o card até ele levantar. Abaixo disso o toque é clique ou rolagem. */
export const ESPERA_MS = 300;
/** Quanto o dedo pode andar durante a espera sem virar rolagem. */
const FOLGA = 8;
/** Faixa na lateral da tela que passa de coluna. */
const BORDA = 48;
/** Primeira passada de coluna e intervalo entre as seguintes, com o dedo parado na borda. */
export const PRIMEIRA_PASSADA_MS = 350;
const PROXIMA_PASSADA_MS = 700;
/** Faixa no alto e embaixo que rola a página, e o passo por quadro. */
const BORDA_VERTICAL = 96;
const PASSO_VERTICAL = 10;

type Arraste = {
  card: HTMLElement;
  origem: string;
  fantasma: HTMLElement;
  dx: number;
  dy: number;
  alvo: HTMLElement | null;
  /** Card que vinha logo depois na coluna de origem (`null` = era o último). */
  vizinho: string | null;
  /** O espaço que abre na lista onde o card vai cair. */
  vaga: HTMLElement;
  lado: -1 | 0 | 1;
  relogioLado?: ReturnType<typeof setTimeout>;
  quadro?: number;
  x: number;
  y: number;
};

function paginaRolavel(el: HTMLElement): HTMLElement {
  for (let pai = el.parentElement; pai; pai = pai.parentElement) {
    const { overflowY } = getComputedStyle(pai);
    if ((overflowY === "auto" || overflowY === "scroll") && pai.scrollHeight > pai.clientHeight) return pai;
  }
  return document.documentElement;
}

/**
 * Arraste de card no quadro do celular, como no Trello e no ClickUp: segurar levanta o
 * card, levar o dedo à lateral passa de coluna e soltar move. Deslizar sem segurar
 * continua rolando o quadro. Enquanto o card está no ar, os outros abrem uma vaga no lugar
 * em que ele vai cair, dentro da mesma coluna ou em outra. Os cards são marcados com
 * `data-card-id`, as colunas com `data-coluna` e a lista de cada uma com `data-lista`.
 * `antesDe` é o card que fica depois do solto (`null` = fim). Sem `onMover`, nada é ligado.
 */
export function useArrasteToque(
  trilho: RefObject<HTMLElement | null>,
  onMover?: (cardId: string, colunaId: string, antesDe: string | null) => void
) {
  const mover = useRef(onMover);
  mover.current = onMover;
  const ligado = !!onMover;

  useEffect(() => {
    const el = trilho.current;
    if (!el || !ligado) return;

    let espera: ReturnType<typeof setTimeout> | undefined;
    let inicio: { x: number; y: number } | null = null;
    let arraste: Arraste | null = null;
    let engolirClique = false;

    const colunas = () => Array.from(el.querySelectorAll<HTMLElement>("[data-coluna]"));

    // Só classes que o app já usa: variante nova entra no CSS do carregamento inicial.
    const destacar = (coluna: HTMLElement | null, ligar: boolean) => {
      if (!coluna) return;
      for (const c of ["bg-brand/5", "ring-2", "ring-inset", "ring-brand/40"]) coluna.classList.toggle(c, ligar);
      coluna.classList.toggle("bg-muted/50", !ligar);
      if (ligar) coluna.dataset.alvo = "true";
      else delete coluna.dataset.alvo;
    };

    const cardsDe = (lista: Element, fora: HTMLElement) =>
      Array.from(lista.querySelectorAll<HTMLElement>(":scope > [data-card-id]")).filter((c) => c !== fora);

    const proximoCard = (el: Element | null, fora: HTMLElement) => {
      for (let n = el; n; n = n.nextElementSibling) {
        if (n !== fora && n instanceof HTMLElement && n.dataset.cardId) return n.dataset.cardId;
      }
      return null;
    };

    // Os vizinhos deslizam até o novo lugar em vez de pular (MOVIMENTO.md).
    const abrirVaga = (lista: Element, antes: HTMLElement | null) => {
      if (!arraste) return;
      const { vaga, card } = arraste;
      const anima = typeof card.animate === "function" && !reduzMovimento();
      const listas = new Set([lista, vaga.parentElement ?? lista]);
      const cards = anima ? [...listas].flatMap((l) => cardsDe(l, card)) : [];
      const topos = cards.map((c) => c.getBoundingClientRect().top);
      lista.insertBefore(vaga, antes);
      cards.forEach((c, i) => {
        const y = topos[i] - c.getBoundingClientRect().top;
        if (y) c.animate({ transform: [`translateY(${y}px)`, "none"] }, { duration: 180, easing: "ease-out" });
      });
    };

    const mostrarVazio = () => {
      for (const vazio of el.querySelectorAll<HTMLElement>("[data-vazio]")) {
        vazio.style.display = arraste && vazio.parentElement === arraste.vaga.parentElement ? "none" : "";
      }
    };

    const posicionarVaga = () => {
      if (!arraste?.alvo) return;
      const lista = arraste.alvo.querySelector("[data-lista]");
      if (!lista) return;
      const { y, card, vaga } = arraste;
      const antes =
        cardsDe(lista, card).find((c) => {
          const r = c.getBoundingClientRect();
          return y < r.top + r.height / 2;
        }) ?? null;
      const jaEsta =
        vaga.parentElement === lista && proximoCard(vaga.nextElementSibling, card) === (antes?.dataset.cardId ?? null);
      if (jaEsta) return;
      abrirVaga(lista, antes);
      mostrarVazio();
      haptico("leve");
    };

    const marcarAlvo = () => {
      if (!arraste) return;
      // Só a horizontal decide: soltar abaixo de uma coluna curta vale para ela.
      const { x } = arraste;
      const sob =
        colunas().find((c) => {
          const r = c.getBoundingClientRect();
          return x >= r.left && x <= r.right;
        }) ?? null;
      if (sob !== arraste.alvo) {
        destacar(arraste.alvo, false);
        arraste.alvo = sob;
        if (sob && sob.dataset.coluna !== arraste.origem) destacar(sob, true);
      }
      posicionarVaga();
    };

    const passarColuna = (lado: -1 | 1) => {
      const todas = colunas();
      const base = todas[0]?.offsetLeft ?? 0;
      const posicoes = todas.map((c) => c.offsetLeft - base);
      const atual = posicoes.reduce(
        (melhor, p, i) => (Math.abs(p - el.scrollLeft) < Math.abs(posicoes[melhor] - el.scrollLeft) ? i : melhor),
        0
      );
      const destino = Math.min(Math.max(atual + lado, 0), todas.length - 1);
      if (destino !== atual) el.scrollTo({ left: posicoes[destino], behavior: "smooth" });
    };

    const vigiarBorda = () => {
      if (!arraste) return;
      const lado = arraste.x < BORDA ? -1 : arraste.x > window.innerWidth - BORDA ? 1 : 0;
      if (lado === arraste.lado) return;
      clearTimeout(arraste.relogioLado);
      arraste.lado = lado;
      if (!lado) return;
      const passar = () => {
        passarColuna(lado);
        if (arraste) arraste.relogioLado = setTimeout(passar, PROXIMA_PASSADA_MS);
      };
      arraste.relogioLado = setTimeout(passar, PRIMEIRA_PASSADA_MS);
    };

    // Roda enquanto o card está no ar: a coluna sob o dedo muda mesmo com o dedo parado.
    const quadro = () => {
      if (!arraste) return;
      const subir = arraste.y < BORDA_VERTICAL;
      const descer = arraste.y > window.innerHeight - BORDA_VERTICAL;
      if (subir || descer) paginaRolavel(el).scrollTop += subir ? -PASSO_VERTICAL : PASSO_VERTICAL;
      marcarAlvo();
      arraste.quadro = requestAnimationFrame(quadro);
    };

    const posicionar = () => {
      if (!arraste) return;
      arraste.fantasma.style.translate = `${arraste.x - arraste.dx}px ${arraste.y - arraste.dy}px`;
    };

    const levantar = (card: HTMLElement, x: number, y: number) => {
      const origem = card.closest<HTMLElement>("[data-coluna]")?.dataset.coluna;
      if (!origem) return;
      const r = card.getBoundingClientRect();
      const fantasma = card.cloneNode(true) as HTMLElement;
      fantasma.removeAttribute("data-card-id");
      fantasma.setAttribute("aria-hidden", "true");
      fantasma.dataset.fantasma = "true";
      Object.assign(fantasma.style, {
        position: "fixed",
        left: "0",
        top: "0",
        width: `${r.width}px`,
        zIndex: "100",
        pointerEvents: "none",
        rotate: "3deg",
        scale: "1.03",
        filter: "drop-shadow(0 12px 18px rgb(0 0 0 / 0.22))",
      });
      document.body.appendChild(fantasma);
      const vaga = document.createElement("div");
      vaga.dataset.vaga = "";
      vaga.setAttribute("aria-hidden", "true");
      vaga.className = "shrink-0 rounded-lg border-2 border-dashed border-brand/40 bg-brand/5";
      vaga.style.height = `${r.height}px`;
      // O card sai da lista e a vaga entra no lugar dele: nada se mexe até o dedo andar.
      card.parentElement?.insertBefore(vaga, card);
      const vizinho = proximoCard(card.nextElementSibling, card);
      card.style.display = "none";
      // Com o encaixe ligado, o navegador briga com a passagem de coluna pela borda.
      el.style.scrollSnapType = "none";
      arraste = { card, origem, vaga, vizinho, fantasma, dx: x - r.left, dy: y - r.top, alvo: null, lado: 0, x, y };
      posicionar();
      haptico("leve");
      arraste.quadro = requestAnimationFrame(quadro);
    };

    const encerrar = () => {
      clearTimeout(espera);
      inicio = null;
      if (!arraste) return;
      clearTimeout(arraste.relogioLado);
      if (arraste.quadro) cancelAnimationFrame(arraste.quadro);
      destacar(arraste.alvo, false);
      arraste.fantasma.remove();
      arraste.card.style.removeProperty("display");
      arraste.vaga.remove();
      el.style.removeProperty("scroll-snap-type");
      arraste = null;
      mostrarVazio();
    };

    const tocar = (e: TouchEvent) => {
      engolirClique = false;
      if (e.touches.length > 1) return encerrar();
      const alvo = e.target as HTMLElement;
      // Menu do card e outros disparadores continuam só de toque.
      if (alvo.closest("[aria-haspopup]")) return;
      const card = alvo.closest<HTMLElement>("[data-card-id]");
      if (!card) return;
      const { clientX: x, clientY: y } = e.touches[0];
      inicio = { x, y };
      espera = setTimeout(() => levantar(card, x, y), ESPERA_MS);
    };

    const arrastar = (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0];
      if (!arraste) {
        if (inicio && Math.hypot(x - inicio.x, y - inicio.y) > FOLGA) encerrar();
        return;
      }
      e.preventDefault();
      arraste.x = x;
      arraste.y = y;
      posicionar();
      marcarAlvo();
      vigiarBorda();
    };

    const soltar = (e: TouchEvent) => {
      if (!arraste) return encerrar();
      e.preventDefault();
      engolirClique = true;
      marcarAlvo();
      const { card, origem, alvo, vaga, vizinho } = arraste;
      const destino = alvo?.dataset.coluna;
      const id = card.dataset.cardId;
      const naVaga = !!alvo && alvo.contains(vaga);
      const antesDe = naVaga ? proximoCard(vaga.nextElementSibling, card) : null;
      encerrar();
      if (id && destino && (destino !== origem || (naVaga && antesDe !== vizinho))) {
        haptico("sucesso");
        mover.current?.(id, destino, antesDe);
      }
    };

    const clicar = (e: MouseEvent) => {
      if (!engolirClique) return;
      engolirClique = false;
      e.preventDefault();
      e.stopPropagation();
    };
    // Segurar abre o menu de contexto do navegador, que roubaria o gesto.
    const menuDeContexto = (e: Event) => {
      if (inicio || arraste) e.preventDefault();
    };

    el.addEventListener("touchstart", tocar, { passive: true });
    el.addEventListener("touchmove", arrastar, { passive: false });
    el.addEventListener("touchend", soltar);
    el.addEventListener("touchcancel", encerrar);
    el.addEventListener("contextmenu", menuDeContexto);
    el.addEventListener("click", clicar, true);
    return () => {
      encerrar();
      el.removeEventListener("touchstart", tocar);
      el.removeEventListener("touchmove", arrastar);
      el.removeEventListener("touchend", soltar);
      el.removeEventListener("touchcancel", encerrar);
      el.removeEventListener("contextmenu", menuDeContexto);
      el.removeEventListener("click", clicar, true);
    };
  }, [trilho, ligado]);
}
