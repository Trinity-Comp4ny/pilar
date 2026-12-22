import { useMemo, useState } from "react";
import { ArrowRight, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAplicarPrevisao, type Evidencia } from "@/hooks/useConfirmacoes";
import { formatDateLocal } from "@/lib/businessDays";
import { haQuanto } from "@/lib/confirmacao";
import { formatDate, formatDateShort } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { calcularImpacto, entregaEstimada, folgaDoContrato } from "@/pages/projetos/lib/impactoPrevisao";
import type { DisciplinaResponsavel } from "@/types/projetos";

const diasUteis = (n: number) => `${n} ${n === 1 ? "dia útil" : "dias úteis"}`;

/** Previsão que alguém informou e ainda não virou data da disciplina. */
type Pendente = { disc: DisciplinaResponsavel; evidencia: Evidencia };

interface Props {
  disciplinas: DisciplinaResponsavel[];
  evidencias: Map<string, Evidencia> | undefined;
  contrato?: string | null;
  canEdit: boolean;
  onAbrirEscopo: () => void;
}

/** Prazo do contrato, entrega prevista e as previsões da equipe à espera de decisão (SPEC 182). */
export function PrevisaoInformada({ disciplinas, evidencias, contrato, canEdit, onAbrirEscopo }: Props) {
  const [aberta, setAberta] = useState<Pendente | null>(null);
  const hoje = formatDateLocal(new Date());
  const prevista = useMemo(() => entregaEstimada(disciplinas, hoje), [disciplinas, hoje]);
  const concluido = disciplinas.length > 0 && disciplinas.every((d) => d.status === "Concluído" || d.data_final);
  const pendentes = disciplinas.flatMap((disc): Pendente[] => {
    const evidencia = disc.id ? evidencias?.get(disc.id) : undefined;
    return evidencia?.previsao && !evidencia.previsao_aplicada && evidencia.previsao !== disc.data_previsao
      ? [{ disc, evidencia }]
      : [];
  });

  return (
    <>
      {contrato && prevista && !concluido && (
        <dl className="flex flex-wrap gap-x-8 gap-y-2 px-1 text-sm">
          <Dado rotulo="Prazo do contrato">{formatDate(contrato)}</Dado>
          <Dado rotulo="Entrega prevista">
            {formatDate(prevista)} <Folga prevista={prevista} contrato={contrato} />
          </Dado>
        </dl>
      )}

      {pendentes.length > 0 && (
        <Card className="divide-y">
          {pendentes.map((p) => (
            <div key={p.disc.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {p.disc.disciplina}: <Mudanca de={p.disc.data_previsao} para={p.evidencia.previsao} />
                </p>
                <p className="text-xs text-muted-foreground">{origem(p.evidencia)}. A data ainda não mudou.</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setAberta(p)}>
                Ver impacto
              </Button>
            </div>
          ))}
        </Card>
      )}

      {aberta && (
        <ImpactoDialog
          pendente={aberta}
          disciplinas={disciplinas}
          contrato={contrato}
          hoje={hoje}
          canEdit={canEdit}
          onAbrirEscopo={onAbrirEscopo}
          onClose={() => setAberta(null)}
        />
      )}
    </>
  );
}

function origem(e: Evidencia): string {
  const quem = e.confirmado_por ? `Informada por ${e.confirmado_por}` : "Informada pela equipe";
  return e.confirmado_em ? `${quem}, ${haQuanto(e.confirmado_em)}` : quem;
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function Folga({ prevista, contrato }: { prevista: string; contrato: string }) {
  const { folga, atraso } = folgaDoContrato(prevista, contrato);
  if (atraso > 0) return <span className="text-xs text-danger-strong">{diasUteis(atraso)} depois do contrato</span>;
  return (
    <span className="text-xs font-normal text-muted-foreground">
      {folga > 0 ? `folga de ${diasUteis(folga)}` : "sem folga"}
    </span>
  );
}

function Mudanca({ de, para }: { de?: string; para: string }) {
  return (
    <span className="whitespace-nowrap">
      {de ? formatDateShort(de) : "sem data"} <ArrowRight className="inline h-3 w-3" aria-label="para" />{" "}
      {formatDateShort(para)}
    </span>
  );
}

function ImpactoDialog({
  pendente: { disc, evidencia },
  disciplinas,
  contrato,
  hoje,
  canEdit,
  onAbrirEscopo,
  onClose,
}: {
  pendente: Pendente;
  hoje: string;
  onClose: () => void;
} & Omit<Props, "evidencias">) {
  const aplicar = useAplicarPrevisao();
  const impacto = calcularImpacto(disciplinas, disc.id!, evidencia.previsao, hoje);
  const passa = contrato && impacto.entregaDepois ? folgaDoContrato(impacto.entregaDepois, contrato).atraso : 0;

  const confirmar = async () => {
    try {
      await aplicar.mutateAsync({
        confirmacaoId: evidencia.confirmacao_id,
        sucessoras: impacto.sucessoras.map(({ id, inicio, fim }) => ({ id, inicio, fim })),
      });
      toast.success("Cronograma atualizado", { description: "O prazo do contrato segue o mesmo." });
      onClose();
    } catch (e) {
      toast.error("Cronograma não atualizado", { description: getSafeErrorMessage(e) });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Impacto da nova previsão"
      description={
        <>
          {disc.disciplina}: <Mudanca de={disc.data_previsao} para={evidencia.previsao} />
        </>
      }
      cancelLabel="Manter datas"
      submitLabel="Aplicar como previsão"
      onSubmit={() => void confirmar()}
      submitDisabled={!canEdit}
      isPending={aplicar.isPending}
    >
      <div className="space-y-4 text-sm">
        <section>
          <h3 className="mb-1 text-xs text-muted-foreground">Disciplinas que dependem desta</h3>
          {impacto.sucessoras.length === 0 ? (
            <p>Nenhuma outra disciplina muda de data.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {impacto.sucessoras.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2">
                  <span className="font-medium">{s.nome}</span>
                  <span className="text-muted-foreground">
                    início <Mudanca de={s.inicioAtual} para={s.inicio} /> · fim <Mudanca de={s.fimAtual} para={s.fim} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {impacto.entregaDepois && (
          <section>
            <h3 className="mb-1 text-xs text-muted-foreground">Entrega final</h3>
            <p className="font-medium">
              {impacto.entregaAntes && impacto.entregaAntes !== impacto.entregaDepois ? (
                <Mudanca de={impacto.entregaAntes} para={impacto.entregaDepois} />
              ) : (
                `segue em ${formatDate(impacto.entregaDepois)}`
              )}{" "}
              {contrato && <Folga prevista={impacto.entregaDepois} contrato={contrato} />}
            </p>
          </section>
        )}

        {passa > 0 && (
          <div className="rounded-md bg-danger-soft px-3 py-2 text-danger-strong">
            A Pilar não muda o prazo combinado com o cliente. Negocie a data ou registre um aditivo.{" "}
            <button type="button" className="font-medium underline underline-offset-2" onClick={onAbrirEscopo}>
              Abrir escopo e aditivos
            </button>
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          {origem(evidencia)}. Datas calculadas em dias úteis, pela ordem do fluxo. Aplicar muda só a previsão interna.
          {!canEdit && " Só quem edita o projeto pode aplicar."}
        </p>
      </div>
    </FormDialog>
  );
}
