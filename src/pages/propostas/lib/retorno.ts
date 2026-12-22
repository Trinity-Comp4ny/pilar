import { formatDate } from "@/lib/format";
import { onlyDigits } from "@/lib/maskUtils";
import type { Tables } from "@/integrations/supabase/types";

export type CanalRetorno = "whatsapp" | "email" | "telefone" | "reuniao" | "outro";
export type TipoRetorno = "contato" | "resposta";

export const CANAIS: { value: CanalRetorno; label: string }[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "E-mail" },
  { value: "telefone", label: "Telefone" },
  { value: "reuniao", label: "Reunião" },
  { value: "outro", label: "Outro" },
];
export const nomeDoCanal = (c: string) => CANAIS.find((x) => x.value === c)?.label ?? "Outro";

/** Linha da view `propostas_retorno`: a data vem do banco, aqui só se escreve o texto. */
export type RetornoDaProposta = Pick<
  Tables<"propostas_retorno">,
  "proposta_id" | "enviada_em" | "contatos" | "respondida_em" | "retorno_em"
>;

export function fraseDoRetorno(r: RetornoDaProposta, hoje: string): string {
  if (r.respondida_em) return "O cliente respondeu. A Pilar não sugere mais retorno.";
  if (!r.enviada_em) return "Esta proposta não tem data de envio registrada, então não há retorno sugerido.";
  if (!r.retorno_em) return "Dois contatos feitos. A Pilar para de sugerir retorno por aqui.";
  const vez = r.contatos ? "Segundo" : "Primeiro";
  if (r.retorno_em > hoje) return `${vez} retorno sugerido para ${formatDate(r.retorno_em)}.`;
  return `${vez} retorno sugerido para ${r.retorno_em === hoje ? "hoje" : formatDate(r.retorno_em)}.`;
}

type Mensagem = {
  nome?: string | null;
  titulo: string;
  enviadaEm: string | null;
  validade: string | null;
  contatos: number;
};

/** Rascunho por modelo, sem IA: nada que a pessoa não tenha cadastrado entra no texto. */
export function rascunhoDaMensagem({ nome, titulo, enviadaEm, validade, contatos }: Mensagem): string {
  const primeiro = nome?.trim().split(/\s+/)[0];
  const linhas = [
    `Olá${primeiro ? `, ${primeiro}` : ""}. Tudo bem?`,
    contatos === 0
      ? `Enviei a proposta "${titulo}"${enviadaEm ? ` em ${formatDate(enviadaEm)}` : ""}. Ficou alguma dúvida sobre o escopo ou o prazo?`
      : `Volto a falar da proposta "${titulo}". Ela ainda faz sentido para vocês? Se algo precisar mudar, me diga que eu ajusto.`,
  ];
  if (validade) linhas.push(`Ela vale até ${formatDate(validade)}.`);
  return linhas.join("\n\n");
}

/** Telefone brasileiro para o wa.me. Nulo quando o cadastro não tem um número completo. */
export function telefoneWhatsApp(contato?: string | null): string | null {
  const d = onlyDigits(contato ?? "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  return d.startsWith("55") && (d.length === 12 || d.length === 13) ? d : null;
}
