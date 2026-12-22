import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { monitoring } from "@/lib/monitoring";

/**
 * Registra breadcrumb do Sentry a cada mudança de rota. A visita no PostHog é contada pelo
 * próprio SDK (`capture_pageview: "history_change"`, src/lib/posthogApp.ts).
 * Deve ser montado dentro de <BrowserRouter>.
 */
export function usePageTracking() {
  const location = useLocation();

  useEffect(() => {
    monitoring.addBreadcrumb("navigation", { path: location.pathname });
  }, [location.pathname]);
}
