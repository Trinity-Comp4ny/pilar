import type { ReactNode } from "react";

/** Título numerado de cada passo do checkout. */
export function TituloEtapa({ numero, children }: { numero: number; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-semibold text-ink">
      <span
        aria-hidden="true"
        className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white"
      >
        {numero}
      </span>
      {children}
    </h2>
  );
}
