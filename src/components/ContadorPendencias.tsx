/** Número de coisas que esperam a pessoa (menu e cards). Zero não aparece. */
export function ContadorPendencias({ total }: { total: number }) {
  if (total <= 0) return null;
  return (
    <span
      className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-danger-soft px-1.5 text-[11px] font-semibold tabular-nums text-danger-strong"
      aria-label={`${total} ${total === 1 ? "pendência" : "pendências"}`}
    >
      {total > 99 ? "99+" : total}
    </span>
  );
}
