// A marca do boot (#boot no index.html, CSS puro) cobre a tela
// enquanto o JavaScript baixa. Quem tira é o React, quando a primeira tela pinta.

const BOOT_ID = "boot";
const FADE_MS = 280;

/** O boot ainda está na tela e não começou a sair. */
export const bootIsShowing = (): boolean => {
  const el = typeof document === "undefined" ? null : document.getElementById(BOOT_ID);
  return Boolean(el && !el.dataset.leaving);
};

/** Tira o boot com fade de 280ms. Chamar mais de uma vez é seguro. */
export const dismissBoot = (): void => {
  const el = document.getElementById(BOOT_ID);
  if (!el || el.dataset.leaving) return;
  el.dataset.leaving = "1";
  requestAnimationFrame(() => {
    el.style.opacity = "0";
    window.setTimeout(() => el.remove(), FADE_MS + 40);
  });
};
