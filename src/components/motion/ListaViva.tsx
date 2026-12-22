import { Children, Component, createRef, isValidElement, type HTMLAttributes, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/utils";
import { reduzMovimento } from "@/components/motion/useRouteEnter";

const LIMITE = 60;
/** Mais que isto de uma vez é filtro ou troca de lista, não uma ação da pessoa: troca direto. */
const MAXIMO_POR_VEZ = 3;
const DEPOIS_DO_ARRASTE_MS = 500;
const CURVA = "cubic-bezier(0.22, 1, 0.36, 1)";

interface Props extends HTMLAttributes<HTMLElement> {
  as?: "div" | "ul" | "section";
  children?: ReactNode;
  refExterno?: Ref<HTMLElement>;
  /** Item sendo arrastado: a biblioteca de arraste já move os vizinhos. */
  arrastando?: boolean;
}

type Lugar = { topo: number; esquerda: number; largura: number; altura: number };
type Foto = Map<HTMLElement, Lugar> | null;

const chaves = (children: ReactNode) =>
  Children.toArray(children)
    .map((c) => (isValidElement(c) ? c.key : null))
    .filter((k) => k !== null)
    .join("|");

const lugar = (el: HTMLElement): Lugar => ({
  topo: el.offsetTop,
  esquerda: el.offsetLeft,
  largura: el.offsetWidth,
  altura: el.offsetHeight,
});

/**
 * Lista em que o item que sai se recolhe, os outros deslizam até o lugar e o que chega
 * aparece (regra 14 do MOVIMENTO.md). Cada filho direto é um item, com a `key` de sempre.
 * Tabela usa `useReordenar`; aqui é classe porque só `getSnapshotBeforeUpdate` mede
 * as posições no instante anterior à mudança.
 */
export class ListaViva extends Component<Props> {
  private raiz = createRef<HTMLElement>();
  private fimDoArraste = 0;

  getSnapshotBeforeUpdate(antes: Props): Foto {
    if (antes.arrastando || this.props.arrastando) this.fimDoArraste = Date.now();
    const raiz = this.raiz.current;
    if (!raiz || Date.now() - this.fimDoArraste < DEPOIS_DO_ARRASTE_MS) return null;
    if (raiz.childElementCount > LIMITE || chaves(antes.children) === chaves(this.props.children)) return null;
    if (typeof raiz.animate !== "function" || reduzMovimento()) return null;
    return new Map(this.filhos(raiz).map((el) => [el, lugar(el)]));
  }

  componentDidUpdate(_antes: Props, _estado: unknown, foto: Foto) {
    const raiz = this.raiz.current;
    if (!foto || !raiz) return;
    const agora = this.filhos(raiz);
    const ficaram = new Set(agora);
    const sairam = [...foto].filter(([el]) => !ficaram.has(el));
    const chegaram = agora.filter((el) => !foto.has(el));
    if (sairam.length > MAXIMO_POR_VEZ || chegaram.length > MAXIMO_POR_VEZ) return;

    sairam.forEach(([el, onde]) => this.despedir(el, onde, raiz));
    chegaram.forEach((el) => el.animate({ opacity: [0, 1] }, { duration: 200, easing: "ease-out" }));
    agora.forEach((el) => {
      const era = foto.get(el);
      if (!era) return;
      const x = era.esquerda - el.offsetLeft;
      const y = era.topo - el.offsetTop;
      if (x || y) el.animate({ transform: [`translate(${x}px, ${y}px)`, "none"] }, { duration: 280, easing: CURVA });
    });
  }

  private filhos(raiz: HTMLElement) {
    return ([...raiz.children] as HTMLElement[]).filter((el) => el.offsetParent && el.dataset.despedida === undefined);
  }

  /** O React já tirou o item: uma cópia sem função some no lugar dele. */
  private despedir(el: HTMLElement, onde: Lugar, raiz: HTMLElement) {
    const copia = el.cloneNode(true) as HTMLElement;
    copia.removeAttribute("id");
    copia.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    copia.inert = true;
    copia.setAttribute("aria-hidden", "true");
    copia.dataset.despedida = "";
    Object.assign(copia.style, {
      position: "absolute",
      top: `${onde.topo}px`,
      left: `${onde.esquerda}px`,
      width: `${onde.largura}px`,
      height: `${onde.altura}px`,
      margin: "0",
      pointerEvents: "none",
    });
    // No começo: no fim, ela tiraria do último item o estilo de último (margem, divisória).
    raiz.prepend(copia);
    const saida = copia.animate(
      { opacity: [1, 0], transform: ["none", "scale(0.97)"] },
      { duration: 160, easing: "ease-out", fill: "forwards" }
    );
    const tirar = () => copia.remove();
    saida.finished.then(tirar, tirar);
  }

  private ligar = (el: HTMLElement | null) => {
    (this.raiz as { current: HTMLElement | null }).current = el;
    const { refExterno } = this.props;
    if (typeof refExterno === "function") refExterno(el);
    else if (refExterno) (refExterno as { current: HTMLElement | null }).current = el;
  };

  /** `relative`: a posição dos itens e a da cópia que some valem dentro da lista, com rolagem e tudo. */
  render() {
    const { as: Tag = "div", refExterno: _ref, arrastando: _arrastando, className, ...resto } = this.props;
    return <Tag ref={this.ligar} className={cn("relative", className)} {...resto} />;
  }
}
