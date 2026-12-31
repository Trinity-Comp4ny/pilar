import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ListaViva } from "@/components/motion/ListaViva";
import { ConfirmarDisciplinaDialog, type AlvoConfirmacao } from "@/components/confirmacao/ConfirmarDisciplinaDialog";
import { useConfirmarDisciplina } from "@/hooks/useConfirmacoes";
import {
  useRecusarPrevisao,
  type PedidoSemAcesso,
  type PrevisaoAlemDoPrazo,
} from "@/pages/chat/hooks/useConfirmacoesSemAcesso";
import { formatDateLocal } from "@/lib/businessDays";
import { RESPOSTAS, type Resposta } from "@/lib/confirmacao";
import { formatDate } from "@/lib/format";
import { plural } from "@/lib/pendencias";
import { getSafeErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";

const OPCOES: Resposta[] = ["em_andamento", "em_revisao", "concluida", "bloqueada", "nao_sei"];
const POR_VEZ = 5;

function prazoEmTexto(prazo: string | null): { texto: string; tom: string } | null {
  if (!prazo) return null;
  const dia = (iso: string) => new Date(`${iso}T12:00:00`).getTime();
  const dias = Math.round((dia(prazo) - dia(formatDateLocal(new Date()))) / 86_400_000);
  if (dias < 0) return { texto: `Atrasada há ${plural(-dias, "dia", "dias")}`, tom: "text-danger-strong" };
  if (dias === 0) return { texto: "Vence hoje", tom: "text-warning-strong" };
  return {
    texto: `Vence em ${plural(dias, "dia", "dias")}`,
    tom: dias <= 3 ? "text-warning-strong" : "text-muted-foreground",
  };
}

/** Previsões que passam do prazo: manter a data ou ver o impacto e mudar no projeto. */
export function PrevisoesAlemDoPrazo({ itens }: { itens: PrevisaoAlemDoPrazo[] }) {
  const recusar = useRecusarPrevisao();

  const manter = async (p: PrevisaoAlemDoPrazo) => {
    try {
      await recusar.mutateAsync(p.confirmacao_id);
      toast.success("Prazo mantido", { description: "A resposta continua no histórico da disciplina." });
    } catch (e) {
      toast.error("Não foi possível manter o prazo", { description: getSafeErrorMessage(e) });
    }
  };

  return (
    <>
      {itens.map((p) => (
        <Card key={p.confirmacao_id} className="border-brand">
          <CardContent className="space-y-3 p-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">{p.disciplina}: previsão passa do prazo</h3>
              <p className="text-sm text-muted-foreground">{p.projeto}</p>
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Prazo atual</dt>
                <dd className="font-medium">{formatDate(p.prazo)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Previsão informada</dt>
                <dd className="font-medium text-warning-strong">{formatDate(p.previsao)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Informada por</dt>
                <dd>{p.informadaPor}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" disabled={recusar.isPending} onClick={() => manter(p)}>
                Manter prazo
              </Button>
              <Button variant="brand" size="sm" asChild>
                <Link to={`/projetos/${p.projeto_id}#disciplinas`}>Ver impacto e mudar</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </>
  );
}

/** Disciplinas cujo responsável não tem acesso: o administrador responde pelo que souber. */
export function ConfirmarSemAcesso({ pedidos }: { pedidos: PedidoSemAcesso[] }) {
  const confirmar = useConfirmarDisciplina();
  const [alvo, setAlvo] = useState<AlvoConfirmacao | null>(null);
  const [limite, setLimite] = useState(POR_VEZ);
  if (pedidos.length === 0) return null;

  const porProjeto = new Map<string, PedidoSemAcesso[]>();
  for (const p of pedidos.slice(0, limite)) porProjeto.set(p.projeto_id, [...(porProjeto.get(p.projeto_id) ?? []), p]);

  const responder = async (p: PedidoSemAcesso, resposta: Resposta) => {
    // Bloqueio precisa do motivo: abre o formulário.
    if (resposta === "bloqueada") {
      setAlvo({ disciplinaId: p.disciplina_id, disciplina: p.disciplina, projeto: p.projeto, inicial: resposta });
      return;
    }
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
    <ListaViva as="section" aria-labelledby="grupo-confirmar" className="space-y-2">
      <h2 id="grupo-confirmar" className="flex items-baseline gap-2 text-xs font-semibold text-muted-foreground">
        Confirmar disciplinas
        <span className="font-normal">{pedidos.length} sem resposta</span>
      </h2>
      {[...porProjeto.entries()].map(([projetoId, itens]) => (
        <Card key={projetoId}>
          <CardContent className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">{itens[0].projeto}</h3>
                <p className="text-xs text-muted-foreground">
                  O responsável não tem acesso. Responda pelo que você souber.
                </p>
              </div>
              <Link to="/gestao/equipe" className="text-xs underline underline-offset-4">
                Dar acesso em Equipe
              </Link>
            </div>
            <ul className="divide-y border-t">
              {itens.map((p) => {
                const prazo = prazoEmTexto(p.prazo);
                return (
                  <li key={p.id} className="space-y-2 py-3 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{p.disciplina}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.responsaveis ? `${p.responsaveis} · sem acesso à Pilar` : "Sem responsável definido"}
                        </p>
                      </div>
                      {prazo && <span className={cn("shrink-0 text-xs", prazo.tom)}>{prazo.texto}</span>}
                    </div>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={`Situação de ${p.disciplina}`}>
                      {OPCOES.map((o) => (
                        <Button
                          key={o}
                          variant="outline"
                          size="sm"
                          className="max-sm:min-h-11"
                          disabled={confirmar.isPending}
                          onClick={() => responder(p, o)}
                        >
                          {RESPOSTAS[o]}
                        </Button>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ))}
      {pedidos.length > limite && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground"
          onClick={() => setLimite((l) => l + POR_VEZ)}
        >
          Mostrar mais {Math.min(POR_VEZ, pedidos.length - limite)}
        </Button>
      )}
      <ConfirmarDisciplinaDialog alvo={alvo} onClose={() => setAlvo(null)} />
    </ListaViva>
  );
}
