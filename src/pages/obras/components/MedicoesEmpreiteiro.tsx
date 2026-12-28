import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate, formatNumber } from "@/lib/format";
import type { LinhaOrcado } from "@/lib/orcadoRealizado";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useDeleteLancamento } from "@/pages/obras/hooks/useObraConta";
import {
  useExcluirMedicao,
  useMedicoesEmpreiteiro,
  useMedidoNoDiario,
} from "@/pages/obras/hooks/useMedicoesEmpreiteiro";
import { conferirMedicao, type Conferencia, type MedicaoEmpreiteiro } from "@/pages/obras/lib/medicaoEmpreiteiro";
import { AprovarMedicaoDialog } from "./AprovarMedicaoDialog";
import { MedicaoFormDialog } from "./MedicaoFormDialog";

const APROVADAS_A_VISTA = 3;

type Janela = { tipo: "form"; medicao: MedicaoEmpreiteiro | null } | { tipo: "aprovar"; medicao: MedicaoEmpreiteiro };

function Diferenca({ conferencia, unidade }: { conferencia: Conferencia | null; unidade: string }) {
  if (!conferencia) return <span className="text-muted-foreground">Sem medição no diário</span>;
  const saldo = `${formatNumber(conferencia.saldo, 3)} ${unidade}`;
  return conferencia.aMais > 0 ? (
    <span className="text-warning-strong">
      O diário mostra {saldo}: {formatNumber(conferencia.aMais, 3)} a mais
    </span>
  ) : (
    <span className="text-positive-strong">Confere com o diário ({saldo})</span>
  );
}

/** O que cada empreiteiro cobrou, conferido com o diário, até virar despesa (SPEC 218). */
export function MedicoesEmpreiteiro({
  obraId,
  canEdit,
  fornecedores,
  etapas,
}: {
  obraId: string;
  canEdit: boolean;
  fornecedores: { id: string; nome: string }[];
  etapas: LinhaOrcado[];
}) {
  const formatCurrency = useMoneyMask();
  const medicoes = useMedicoesEmpreiteiro(obraId);
  const diario = useMedidoNoDiario(obraId);
  const excluir = useExcluirMedicao(obraId);
  const excluirDespesa = useDeleteLancamento(obraId);
  const [janela, setJanela] = useState<Janela | null>(null);
  const [aRemover, setARemover] = useState<MedicaoEmpreiteiro | null>(null);
  const [verTodas, setVerTodas] = useState(false);

  const nomes = useMemo(() => new Map(fornecedores.map((f) => [f.id, f.nome])), [fornecedores]);
  const todas = useMemo(() => medicoes.data ?? [], [medicoes.data]);
  const registros = useMemo(() => diario.data ?? [], [diario.data]);
  const pendentes = useMemo(
    () =>
      todas
        .filter((m) => !m.lancamento_id)
        .map((medicao) => ({ medicao, conferencia: conferirMedicao(medicao, registros, todas) })),
    [todas, registros]
  );
  const aprovadas = todas.filter((m) => m.lancamento_id);
  const nomeDe = (m: MedicaoEmpreiteiro) => nomes.get(m.fornecedor_id) ?? "Empreiteiro";
  const falhou = medicoes.isError || diario.isError;
  // Sem o diário carregado, "sem medição no diário" seria mentira: a lista espera pelos dois.
  const pronto = medicoes.isSuccess && diario.isSuccess;

  // Quem só lê não precisa de um cartão vazio; o esqueleto da aba já cobriu a primeira carga.
  if (!falhou && (!pronto || (todas.length === 0 && !canEdit))) return null;

  const remover = async () => {
    if (!aRemover) return;
    try {
      if (aRemover.lancamento_id) await excluirDespesa.mutateAsync({ id: aRemover.lancamento_id, tipo: "despesa" });
      else await excluir.mutateAsync(aRemover.id);
      setARemover(null);
    } catch (e) {
      toast.error(aRemover.lancamento_id ? "Não foi possível desfazer" : "Não foi possível excluir", {
        description: getSafeErrorMessage(e, "Tente de novo."),
      });
    }
  };

  return (
    <Card className="rounded-2xl border border-black/5 bg-white">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-ink">Medições de empreiteiro</h3>
            <p className="text-xs text-muted-foreground">
              Compare o que ele cobrou com o diário antes de lançar a despesa.
            </p>
          </div>
          {canEdit && pronto && (
            <Button variant="outline" size="sm" onClick={() => setJanela({ tipo: "form", medicao: null })}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nova medição
            </Button>
          )}
        </div>

        {falhou ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-muted-foreground">Não foi possível carregar as medições.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void medicoes.refetch();
                void diario.refetch();
              }}
            >
              Tentar de novo
            </Button>
          </div>
        ) : (
          <>
            {pendentes.length > 0 && (
              <ul className="divide-y divide-black/5" aria-label="Medições para conferir">
                {pendentes.map(({ medicao: m, conferencia }) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-sm">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="text-ink">
                        {m.servico} · {formatNumber(Number(m.quantidade_cobrada), 3)} {m.unidade}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {nomeDe(m)} · até {formatDate(m.medido_ate)}
                      </p>
                      <p className="text-xs">
                        <Diferenca conferencia={conferencia} unidade={m.unidade} />
                      </p>
                    </div>
                    <span className="tabular-nums text-ink">
                      {formatCurrency(Number(m.quantidade_cobrada) * Number(m.valor_unitario))}
                    </span>
                    {canEdit && (
                      <div className="ml-auto flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Editar medição de ${m.servico}`}
                          onClick={() => setJanela({ tipo: "form", medicao: m })}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Excluir medição de ${m.servico}`}
                          onClick={() => setARemover(m)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setJanela({ tipo: "aprovar", medicao: m })}>
                          Conferir
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {aprovadas.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground">Aprovadas</p>
                <ul className="divide-y divide-black/5" aria-label="Medições aprovadas">
                  {(verTodas ? aprovadas : aprovadas.slice(0, APROVADAS_A_VISTA)).map((m) => {
                    const aprovada = Number(m.quantidade_aprovada);
                    const cobrada = Number(m.quantidade_cobrada);
                    return (
                      <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <p className="text-ink">
                            {m.servico} · {formatNumber(aprovada, 3)} {m.unidade}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {nomeDe(m)} · até {formatDate(m.medido_ate)}
                            {cobrada !== aprovada && ` · cobrou ${formatNumber(cobrada, 3)} ${m.unidade}`}
                          </p>
                        </div>
                        <span className="tabular-nums text-ink">
                          {formatCurrency(aprovada * Number(m.valor_unitario))}
                        </span>
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={`Desfazer aprovação de ${m.servico}`}
                            onClick={() => setARemover(m)}
                          >
                            <Undo2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {aprovadas.length > APROVADAS_A_VISTA && (
                  <Button variant="ghost" size="sm" onClick={() => setVerTodas((v) => !v)}>
                    {verTodas ? "Ver menos" : `Ver todas (${aprovadas.length})`}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>

      {janela?.tipo === "form" && (
        <MedicaoFormDialog
          onClose={() => setJanela(null)}
          obraId={obraId}
          medicao={janela.medicao}
          todas={todas}
          diario={registros}
          fornecedores={fornecedores}
          etapas={etapas}
        />
      )}
      {janela?.tipo === "aprovar" && (
        <AprovarMedicaoDialog
          onClose={() => setJanela(null)}
          obraId={obraId}
          medicao={janela.medicao}
          conferencia={conferirMedicao(janela.medicao, registros, todas)}
          empreiteiro={nomeDe(janela.medicao)}
        />
      )}
      <ConfirmDialog
        open={!!aRemover}
        onOpenChange={(v) => !v && setARemover(null)}
        onConfirm={() => void remover()}
        title={aRemover?.lancamento_id ? "Desfazer aprovação?" : "Excluir medição?"}
        itemName={aRemover?.servico}
        description={
          aRemover?.lancamento_id
            ? "A despesa sai da conta da obra, a taxa de administração é estornada e a medição volta para conferência."
            : "A cobrança sai da lista. Nenhuma despesa foi lançada."
        }
        variant="destructive"
        confirmText={aRemover?.lancamento_id ? "Desfazer" : "Excluir"}
        loading={excluir.isPending || excluirDespesa.isPending}
      />
    </Card>
  );
}
