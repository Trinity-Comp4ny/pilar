import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirmarDisciplina, usePedidosParaMim, type PedidoParaMim } from "@/hooks/useConfirmacoes";
import { haQuanto, nomeDaFonte, resumoArquivos, RESPOSTAS, textoDoMotivo, type Resposta } from "@/lib/confirmacao";
import { getSafeErrorMessage } from "@/lib/safeError";
import { ConfirmarDisciplinaDialog, type AlvoConfirmacao } from "@/components/confirmacao/ConfirmarDisciplinaDialog";

/** Um toque resolve; bloqueio e nova previsão abrem o formulário. */
const DIRETAS: Resposta[] = ["em_andamento", "em_revisao", "concluida"];

function porque(p: PedidoParaMim): string | null {
  const { evidencia: ev } = p;
  if (p.motivo === "arquivo_novo") {
    const mudou = resumoArquivos(ev.novos as number | null, ev.alterados as number | null);
    return `${mudou} em ${nomeDaFonte(ev.fonte)}${typeof ev.pasta === "string" ? `, pasta ${ev.pasta}` : ""}.`;
  }
  return textoDoMotivo(p.motivo);
}

/** Pergunta direta em Tarefas (SPEC 177). Some quando não há nada para responder. */
export function ParaResponder() {
  const { data: pedidos } = usePedidosParaMim();
  const confirmar = useConfirmarDisciplina();
  const [alvo, setAlvo] = useState<AlvoConfirmacao | null>(null);
  if (!pedidos?.length) return null;

  const responder = async (p: PedidoParaMim, resposta: Resposta) => {
    try {
      await confirmar.mutateAsync({ disciplinaId: p.disciplina_id, resposta });
      toast.success("Resposta registrada", {
        description: `${p.disciplina}, ${p.projeto}: ${RESPOSTAS[resposta].toLowerCase()}.`,
      });
    } catch (e) {
      toast.error("Não foi possível registrar", { description: getSafeErrorMessage(e) });
    }
  };

  return (
    <section
      aria-labelledby="para-responder"
      className="mb-4 rounded-xl border border-border/60 bg-surface-card"
      data-testid="para-responder"
    >
      <h2 id="para-responder" className="px-4 pt-3 text-sm font-semibold text-foreground">
        Para responder
      </h2>
      <ul className="divide-y divide-border/60">
        {pedidos.map((p) => (
          <li key={p.id} className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-sm text-foreground">
                Como está <span className="font-medium">{p.disciplina}</span> em{" "}
                <Link to={`/projetos/${p.projeto_id}#disciplinas`} className="underline-offset-4 hover:underline">
                  {p.projeto}
                </Link>
                ?
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {porque(p)} Pedido {haQuanto(p.pedido_em)}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {DIRETAS.map((r) => (
                <Button
                  key={r}
                  variant="outline"
                  size="sm"
                  disabled={confirmar.isPending}
                  onClick={() => responder(p, r)}
                >
                  {RESPOSTAS[r]}
                </Button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                disabled={confirmar.isPending}
                onClick={() => setAlvo({ disciplinaId: p.disciplina_id, disciplina: p.disciplina, projeto: p.projeto })}
              >
                Outra resposta
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmarDisciplinaDialog alvo={alvo} onClose={() => setAlvo(null)} />
    </section>
  );
}
