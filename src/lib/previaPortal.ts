/**
 * "Ver como o cliente" (SPEC 200): o escritório abre o portal em somente leitura. Quem barra a
 * escrita é o banco (a sessão de prévia só serve às funções de leitura); aqui fica só o que a tela
 * precisa para mostrar a faixa, desligar os botões e saber para onde voltar.
 */
export const CHAVE_PREVIA = "pilar_portal_previa";

/** Caminho do app para onde "Sair" volta; null quando quem está no portal é o cliente. */
export const voltaDaPrevia = (): string | null => sessionStorage.getItem(CHAVE_PREVIA);

export const emPrevia = (): boolean => voltaDaPrevia() !== null;
