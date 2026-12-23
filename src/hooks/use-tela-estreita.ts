import { useAbaixoDe } from "@/hooks/use-abaixo-de";

const DESKTOP_BREAKPOINT = 1024;

/** Celular e tablet em pé: abaixo disso o cabeçalho e os painéis flutuantes não cabem abertos. */
export function useTelaEstreita() {
  return useAbaixoDe(DESKTOP_BREAKPOINT);
}
