import { CheckCircle2, FolderOpen, Lock, Wallet } from "lucide-react";
import { BusyMark } from "@/components/motion/BusyMark";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePropostaDisciplinas, type Proposta } from "@/hooks/usePropostas";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { linhaGravada, revisoesTotais } from "../lib/escopo";
import { CapacidadeSimulacao } from "./CapacidadeSimulacao";

/** Confirmação do aceite: diz o que a Pilar vai criar antes de criar. */
export function CriarProjetoDialog({
  proposta,
  pendente,
  onCancelar,
  onCriar,
}: {
  proposta: Proposta;
  pendente: boolean;
  onCancelar: () => void;
  onCriar: () => void;
}) {
  const formatCurrency = useMoneyMask();
  const { data: disciplinas = [] } = usePropostaDisciplinas(proposta.id);
  const revisoes = revisoesTotais(disciplinas.map(linhaGravada));
  const resumo = [
    proposta.cliente_nome || proposta.lead_nome,
    proposta.valor_proposto ? formatCurrency(proposta.valor_proposto) : null,
    proposta.prazo_estimado_dias ? `${proposta.prazo_estimado_dias} dias` : null,
  ].filter(Boolean);
  const cria = [
    {
      icon: FolderOpen,
      texto: disciplinas.length
        ? `Projeto com ${disciplinas.length} ${disciplinas.length === 1 ? "disciplina" : "disciplinas"} e orçamento preenchido`
        : "Projeto com os dados desta proposta",
    },
    {
      icon: Lock,
      texto: revisoes ? `Linha de base v1 do escopo (${revisoes} revisões incluídas)` : "Linha de base v1 do escopo",
    },
    { icon: Wallet, texto: "Em seguida, as parcelas a receber" },
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onCancelar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-positive-strong" />
            Converter em Projeto
          </DialogTitle>
          <DialogDescription>
            {proposta.titulo}
            {resumo.length > 0 && ` · ${resumo.join(" · ")}`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg bg-muted/50 p-4">
            <p className="text-sm font-semibold">A Pilar vai criar</p>
            <ul className="mt-2 space-y-2 text-xs">
              {cria.map(({ icon: Icon, texto }) => (
                <li key={texto} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {texto}
                </li>
              ))}
            </ul>
          </div>
          {disciplinas.length > 0 && (
            <CapacidadeSimulacao
              disciplinas={disciplinas.map((d) => ({
                disciplina: d.disciplina,
                horas_estimadas: Number(d.horas_estimadas) || 0,
              }))}
              prazoEstimadoDias={proposta.prazo_estimado_dias || undefined}
            />
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button onClick={onCriar} disabled={pendente} variant="brand">
            {pendente ? (
              <>
                <BusyMark className="mr-2 h-4 w-4" /> Criando...
              </>
            ) : (
              "Criar projeto"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
