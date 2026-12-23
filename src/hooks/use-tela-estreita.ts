import { useAbaixoDe } from "@/hooks/use-abaixo-de";

const DESKTOP_BREAKPOINT = 1024;
const TELA_LARGA_BREAKPOINT = 1280;

/** Celular e tablet em pé: abaixo disso o cabeçalho e os painéis flutuantes não cabem abertos. */
export function useTelaEstreita() {
  return useAbaixoDe(DESKTOP_BREAKPOINT);
}

/** Abaixo disso, um cabeçalho com muitas ações espreme o título (tablet deitado). */
export function useTelaMedia() {
  return useAbaixoDe(TELA_LARGA_BREAKPOINT);
}
