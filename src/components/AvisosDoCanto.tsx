import { Suspense, lazy } from "react";

// Preguiçosos: só quem tem aviso para mostrar paga o download.
const AceiteTermosBanner = lazy(() =>
  import("@/components/AceiteTermosBanner").then((m) => ({ default: m.AceiteTermosBanner }))
);
// Ouvinte do service worker (clique na notificação do sistema): vive aqui porque este
// arquivo já é preguiçoso e montado uma vez no Layout, então não pesa no carregamento inicial.
const PushMensagensMount = lazy(() =>
  import("@/components/PushMensagensMount").then((m) => ({ default: m.PushMensagensMount }))
);
const AvisoAtivarPush = lazy(() =>
  import("@/components/AvisoAtivarPush").then((m) => ({ default: m.AvisoAtivarPush }))
);

/**
 * Canto inferior direito do app: os avisos que não bloqueiam a tela (Termos atualizados em cima,
 * convite para a notificação do sistema embaixo). Quem posiciona é a `PilhaDoCanto`, junto com NPS
 * e checklist.
 */
export function AvisosDoCanto() {
  return (
    <Suspense fallback={null}>
      <AceiteTermosBanner modo="faixa" />
      <AvisoAtivarPush />
      <PushMensagensMount />
    </Suspense>
  );
}
