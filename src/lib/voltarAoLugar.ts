/**
 * "Voltar" traz a tela como estava: lembra, enquanto o app está aberto, o endereço (com filtros,
 * visão e ordem) e a rolagem de cada tela. Só em memória: some ao recarregar ou sair.
 */
const enderecos = new Map<string, string>();
const rolagens = new Map<string, number>();

/** Marca do link que volta para uma lista (a trilha do cabeçalho), para a tela repor a rolagem. */
export const ESTADO_VOLTAR = { voltarAoLugar: true } as const;

export function vemDeVolta(estado: unknown): boolean {
  return !!estado && typeof estado === "object" && "voltarAoLugar" in estado;
}

export function lembrarEndereco(caminho: string, busca: string) {
  enderecos.set(caminho, busca);
}

/** Endereço da tela com os últimos filtros. Quem já traz a própria busca fica como está. */
export function enderecoLembrado(para: string): string {
  return para.includes("?") ? para : para + (enderecos.get(para) ?? "");
}

export function lembrarRolagem(caminho: string, topo: number) {
  rolagens.set(caminho, topo);
}

export function rolagemLembrada(caminho: string): number {
  return rolagens.get(caminho) ?? 0;
}

export function esquecerLugares() {
  enderecos.clear();
  rolagens.clear();
}
