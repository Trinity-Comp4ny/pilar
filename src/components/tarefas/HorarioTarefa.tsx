import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { horarioInvalido, umaHoraDepois } from "@/lib/tarefas/horario";

type Props = {
  inicio: string;
  fim: string;
  onChange: (inicio: string, fim: string) => void;
  disabled?: boolean;
};

/** Início e fim opcionais da tarefa no dia do prazo. Vazio = dia inteiro. */
export function HorarioTarefa({ inicio, fim, onChange, disabled }: Props) {
  const erro = horarioInvalido(inicio, fim);
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Input
          type="time"
          aria-label="Hora de início"
          value={inicio}
          disabled={disabled}
          onChange={(e) => {
            const novo = e.target.value;
            // Sem início não há fim; ao marcar o início, sugere uma hora de duração.
            onChange(novo, !novo ? "" : fim || umaHoraDepois(novo));
          }}
          className="h-9 min-w-0 flex-1 px-2"
        />
        <span className="text-sm text-muted-foreground">até</span>
        <Input
          type="time"
          aria-label="Hora de fim"
          value={fim}
          disabled={disabled || !inicio}
          onChange={(e) => onChange(inicio, e.target.value)}
          aria-invalid={erro}
          className={cn("h-9 min-w-0 flex-1 px-2", erro && "border-destructive")}
        />
      </div>
      {erro && (
        <p role="alert" className="text-xs text-destructive">
          O fim precisa ser depois do início.
        </p>
      )}
    </div>
  );
}
