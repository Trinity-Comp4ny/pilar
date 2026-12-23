import { useAbaixoDe } from "@/hooks/use-abaixo-de";

const MOBILE_BREAKPOINT = 768;

export function useIsMobile() {
  return useAbaixoDe(MOBILE_BREAKPOINT);
}
