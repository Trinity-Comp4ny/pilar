import { cn } from "@/lib/utils";
import { agenteDe } from "./time";

/** O rosto do agente: ícone do que ele cuida, na cor do módulo. Decorativo, o nome vai ao lado. */
export function AgenteIcone({ id, className }: { id?: string; className?: string }) {
  const { icone: Icone, fundo } = agenteDe(id);
  return (
    <span
      aria-hidden="true"
      className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink", fundo, className)}
    >
      <Icone className="h-[60%] w-[60%]" stroke={1.75} />
    </span>
  );
}
