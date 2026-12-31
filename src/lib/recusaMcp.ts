import { getRawErrorMessage, getSafeErrorMessage } from "./safeError";

/** Motivos que o banco devolve ao revisar um pedido de app de IA, em texto para quem aprova. */
const MOTIVOS: [RegExp, string][] = [
  [
    /registro mudou depois do pedido/i,
    "O registro mudou depois do pedido: pode já ter sido baixado. Confira no Financeiro e rejeite este pedido.",
  ],
  [
    /permissão do aplicativo não está ativa/i,
    "A permissão do app foi desligada ou mudou depois do pedido. Rejeite este e peça de novo.",
  ],
  [/solicitação encerrada|não está aguardando revisão/i, "Este pedido já foi respondido."],
  [/possível lançamento duplicado/i, "Já existe um lançamento igual. Confira no Financeiro."],
  [/folha já fechada/i, "A folha deste mês já foi fechada."],
  [
    /(registro|lead|proposta|projeto|conta) indisponível/i,
    "O que este pedido mudaria não está mais disponível. Rejeite e peça de novo.",
  ],
];

export function motivoRecusaMcp(erro: unknown): string {
  const bruto = getRawErrorMessage(erro);
  const motivo = MOTIVOS.find(([padrao]) => padrao.test(bruto));
  return motivo ? motivo[1] : getSafeErrorMessage(erro, "Nada foi alterado. Tente de novo ou rejeite o pedido.");
}
