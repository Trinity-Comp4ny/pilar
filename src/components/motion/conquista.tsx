import { toast } from "sonner";
import { PilarMark } from "@/components/motion/PilarMark";

/**
 * O momento de conquista (regra 43 do MOVIMENTO.md): a coluna da Pilar se ergue no aviso,
 * uma vez, ao lado de um fato (quem, quanto, se saiu no prazo). Sóbrio de propósito:
 * o aviso não para ninguém e o título não leva exclamação.
 *
 * Só na virada feita por quem está na tela (enviada para aceita, em andamento para
 * concluída). Mexer em algo que já estava ganho ou concluído usa o `toast` comum.
 */
export function conquista(titulo: string, fatos: (string | null | undefined | false)[] = []) {
  toast.success(titulo, {
    description: fatos.filter(Boolean).join(" · ") || undefined,
    duration: 6000,
    // O sonner fixa o ícone em 16 px fora das camadas do Tailwind: só com `!` ele abre espaço.
    classNames: { icon: "!m-0 !mr-2 !h-9 !w-9" },
    icon: (
      <span className="conquista__selo">
        <PilarMark variant="draw" weight={2.2} className="w-5" />
      </span>
    ),
  });
}

/** Só afirma o que dá para garantir: terminar até o dia previsto. Atraso não é assunto deste aviso. */
export const noPrazo = (previsto: string | null | undefined, hoje = new Date()): string | null => {
  if (!previsto) return null;
  const dia = [hoje.getFullYear(), hoje.getMonth() + 1, hoje.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
  return previsto.slice(0, 10) >= dia ? "Dentro do prazo" : null;
};
