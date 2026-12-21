import { useLocation } from "react-router-dom";
import { useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { sidebarOffset } from "@/lib/shellLayout";
import { Esqueleto } from "./Esqueleto";
import { formaDaTela } from "./formaDaTela";

/**
 * A página inteira em esqueleto enquanto o código dela baixa. Mesma moldura do
 * `PageLayout` (posição, header de 56 px, recuos): quando a página entra, nada pula.
 */
export function EsqueletoDeTela() {
  const { pathname } = useLocation();
  const { state, isMobile } = useSidebar();
  return (
    <div
      className="fixed bottom-0 right-0 z-40 flex flex-col overflow-hidden bg-background"
      style={{ left: sidebarOffset(state, isMobile), top: "var(--faixas-h, 0px)" }}
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-4 md:px-6" aria-hidden="true">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-28 rounded-control max-md:hidden" />
      </div>
      <div className="p-4 md:px-6 md:pt-6">
        <Esqueleto forma={formaDaTela(pathname)} />
      </div>
    </div>
  );
}
