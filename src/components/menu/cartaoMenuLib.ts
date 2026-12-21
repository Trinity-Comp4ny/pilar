import type { Feature } from "@/lib/permissions";

/** O que a pessoa pode deixar no cartão do rodapé do menu. */
export type CartaoId = "creditos" | "caixa" | "entrega" | "obras" | "nenhum";

export const CARTAO_OPCOES: readonly { id: CartaoId; nome: string; feature?: Feature }[] = [
  { id: "creditos", nome: "Créditos de IA" },
  { id: "caixa", nome: "Saldo em caixa", feature: "financeiro" },
  { id: "entrega", nome: "Próxima entrega", feature: "projetos" },
  { id: "obras", nome: "Pendências de obra", feature: "obras_projeto" },
  { id: "nenhum", nome: "Não mostrar" },
];

export function opcoesPermitidas(pode: (feature: Feature) => boolean) {
  return CARTAO_OPCOES.filter((o) => !o.feature || pode(o.feature));
}

const chave = (usuarioId: string) => `pilar:cartao-menu:${usuarioId}`;

/** Preferência por pessoa, neste aparelho. Valor desconhecido cai no padrão. */
export function lerCartao(usuarioId: string): CartaoId {
  try {
    const salvo = localStorage.getItem(chave(usuarioId));
    return CARTAO_OPCOES.find((o) => o.id === salvo)?.id ?? "creditos";
  } catch {
    return "creditos";
  }
}

export function guardarCartao(usuarioId: string, id: CartaoId): void {
  try {
    localStorage.setItem(chave(usuarioId), id);
  } catch {
    // Armazenamento bloqueado (modo privado): vale só até recarregar.
  }
}

export function prazoEmTexto(dias: number): string {
  if (dias === 0) return "Vence hoje";
  return dias === 1 ? "Vence amanhã" : `Vence em ${dias} dias`;
}
