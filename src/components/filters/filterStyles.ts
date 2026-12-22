import { cn } from "@/lib/utils";

/**
 * Classe do gatilho de qualquer filtro (SPEC 124 / ADR 0059): mesma altura, raio e
 * estado ativo em toda tela. Ativo é o verde suave: o verde cheio fica para a ação
 * principal da tela.
 */
export function filterTriggerClass(ativo: boolean, className?: string) {
  return cn(
    "h-9 max-w-[240px] shrink-0 gap-1.5 rounded-control px-3.5 text-[13px] font-normal",
    // Gatilho de filtro é `outline` que muda de estado, não botão primário: a regra
    // contra re-estilizar com bg-brand não se aplica.
    // eslint-disable-next-line no-restricted-syntax
    ativo && "border-brand bg-brand-soft text-ink hover:bg-brand-soft hover:text-ink",
    className
  );
}

/** Texto do filtro de múltipla escolha em uso: o nome quando é um só, a contagem quando são vários. */
export function resumoDaSelecao(rotulo: string, selecionados: string[], nome: (valor: string) => string | undefined) {
  if (selecionados.length === 0) return null;
  return selecionados.length === 1
    ? `${rotulo}: ${nome(selecionados[0]) ?? selecionados[0]}`
    : `${rotulo} (${selecionados.length})`;
}
