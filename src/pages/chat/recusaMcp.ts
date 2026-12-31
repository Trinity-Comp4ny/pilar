import { getRawErrorMessage, getSafeErrorMessage } from "@/lib/safeError";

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

/** `definitiva`: repetir o mesmo clique não muda o resultado, então a janela pode fechar. */
export function recusaMcp(erro: unknown): { motivo: string; definitiva: boolean } {
  const bruto = getRawErrorMessage(erro);
  const conhecido = MOTIVOS.find(([padrao]) => padrao.test(bruto));
  if (conhecido) return { motivo: conhecido[1], definitiva: true };
  const motivo = getSafeErrorMessage(erro, "Nada foi alterado. Tente de novo ou rejeite o pedido.");
  return { motivo, definitiva: false };
}
