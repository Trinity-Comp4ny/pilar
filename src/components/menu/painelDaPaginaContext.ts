import { createContext } from "react";

/** Espaço do menu lateral que a página aberta pode preencher (ex.: seções do projeto). */
export interface PainelDaPaginaSlot {
  /** Onde o conteúdo da página entra; nulo enquanto o painel não está na tela. */
  el: HTMLElement | null;
  setEl: (el: HTMLElement | null) => void;
  /** Há página usando o painel: a sidebar troca os itens do módulo pelo espaço dela. */
  ocupado: boolean;
  /** Chamado ao montar; devolve a função que libera o painel. */
  ocupar: () => () => void;
  /** Painel aberto e fixo ao lado do conteúdo (não recolhido, nem por cima, nem no celular). */
  fixo: boolean;
}

export const PainelDaPaginaContext = createContext<PainelDaPaginaSlot>({
  el: null,
  setEl: () => {},
  ocupado: false,
  ocupar: () => () => {},
  fixo: false,
});
