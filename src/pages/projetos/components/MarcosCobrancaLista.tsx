import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { FormDialog } from "@/components/FormDialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useConcluirMarco, useMarcosCobranca, useSalvarMarcos } from "../hooks/useMarcosCobranca";
import {
  erroDosMarcos,
  SITUACAO_MARCO_LABEL,
  situacaoDoMarco,
  valorDoMarco,
  type MarcoCobranca,
  type MarcoRascunho,
} from "../lib/marcosCobranca";
import { MarcosCobrancaEditor } from "./MarcosCobrancaEditor";

interface Props {
  projetoId: string;
  contrato: number;
  canEdit: boolean;
}

const hojeISO = () => new Date().toISOString().slice(0, 10);

function somaDias(iso: string, dias: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Etapas de cobrança do projeto: prevista, a receber sem data ou concluída (com o título gerado). */
export function MarcosCobrancaLista({ projetoId, contrato, canEdit }: Props) {
  const { data: marcos = [] } = useMarcosCobranca(projetoId);
  const concluir = useConcluirMarco(projetoId);
  const [alvo, setAlvo] = useState<MarcoCobranca | null>(null);
  const salvar = useSalvarMarcos(projetoId);
  const [data, setData] = useState(hojeISO());
  const [rascunho, setRascunho] = useState<MarcoRascunho[] | null>(null);

  if (marcos.length === 0) return null;
  const temConcluida = marcos.some((m) => !!m.data_conclusao);
  const abrirEdicao = () =>
    setRascunho(
      marcos.map((m) => ({
        chave: m.id,
        nome: m.nome,
        percentual: String(m.percentual),
        prazo_limite: m.prazo_limite ?? "",
        dias_para_pagar: String(m.dias_para_pagar),
      }))
    );
  const salvarEdicao = async () => {
    if (!rascunho) return;
    try {
      await salvar.mutateAsync(rascunho);
      toast.success("Etapas atualizadas");
      setRascunho(null);
    } catch (e) {
      toast.error("Não foi possível salvar as etapas", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };
  const percentuais = marcos.map((m) => m.percentual);

  const confirmar = async () => {
    if (!alvo) return;
    try {
      await concluir.mutateAsync({ marcoId: alvo.id, data });
      toast.success("Etapa concluída", {
        description: `Título a receber gerado, vence em ${formatDate(somaDias(data, alvo.dias_para_pagar))}.`,
      });
      setAlvo(null);
    } catch (e) {
      toast.error("Não foi possível concluir a etapa", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <section className="space-y-2" aria-label="Cobrança por etapa">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Cobrança por etapa</h3>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={abrirEdicao} disabled={temConcluida}>
            Editar etapas
          </Button>
        )}
      </div>
      {canEdit && temConcluida && (
        <p className="text-xs text-muted-foreground">
          Não dá para editar as etapas depois que uma foi concluída: o título a receber dela já foi gerado.
        </p>
      )}
      <ul className="divide-y rounded-lg border">
        {marcos.map((m, i) => {
          const situacao = situacaoDoMarco(m);
          return (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {m.ordem}. {m.nome} <span className="text-muted-foreground">({m.percentual}%)</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {situacao === "concluida"
                    ? `Concluída em ${formatDate(m.data_conclusao!)}`
                    : situacao === "prevista"
                      ? `Prevista para ${formatDate(m.prazo_limite!)}`
                      : "Sem prazo limite"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium tabular-nums">
                  {contrato > 0 ? formatCurrency(valorDoMarco(contrato, percentuais, i)) : ""}
                </span>
                <Badge variant="outline">{SITUACAO_MARCO_LABEL[situacao]}</Badge>
                {canEdit && situacao !== "concluida" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setData(hojeISO());
                      setAlvo(m);
                    }}
                  >
                    Concluir etapa
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <FormDialog
        open={!!rascunho}
        onOpenChange={(o) => !o && setRascunho(null)}
        title="Editar etapas de cobrança"
        description="Ajuste nomes, percentuais e prazos. A soma precisa fechar 100%."
        size="lg"
        submitLabel="Salvar etapas"
        isPending={salvar.isPending}
        submitDisabled={!rascunho || !!erroDosMarcos(rascunho)}
        onSubmit={salvarEdicao}
      >
        {rascunho && <MarcosCobrancaEditor marcos={rascunho} onChange={setRascunho} contrato={contrato} />}
      </FormDialog>

      <FormDialog
        open={!!alvo}
        onOpenChange={(o) => !o && setAlvo(null)}
        title="Concluir etapa"
        description={alvo ? `${alvo.nome}: ao concluir, o título a receber é gerado.` : undefined}
        size="sm"
        submitLabel="Concluir etapa"
        isPending={concluir.isPending}
        submitDisabled={!data}
        onSubmit={confirmar}
      >
        <div className="space-y-1.5">
          <Label htmlFor="marco-data-conclusao">Data de conclusão</Label>
          <DatePicker id="marco-data-conclusao" value={data} onChange={setData} />
          {alvo && data && (
            <p className="text-xs text-muted-foreground">
              Vencimento: {formatDate(somaDias(data, alvo.dias_para_pagar))} ({alvo.dias_para_pagar} dias depois).
            </p>
          )}
        </div>
      </FormDialog>
    </section>
  );
}
