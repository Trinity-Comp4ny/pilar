import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { FormDialog } from "@/components/FormDialog";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatDateShort } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import {
  useDefinirCausa,
  useDefinirRevisoesIncluidas,
  useRevisoesDoProjeto,
} from "@/pages/projetos/hooks/useRevisoesDoProjeto";
import {
  CAUSAS,
  compararComContrato,
  contarCausas,
  type CausaRevisao,
  type LinhaContrato,
  type RevisaoDoProjeto,
} from "@/pages/projetos/lib/contratoDisciplinas";
import type { ProjetoDisciplinaDB } from "@/types/projetos";

interface Props {
  projetoId: string;
  disciplinas: ProjetoDisciplinaDB[];
  canEdit: boolean;
  /** Ausente para quem não pode criar aditivo (precisa do financeiro). */
  onPrepararAditivo?: (origem: { disciplinaId: string; descricao: string; motivo: string }) => void;
}

const ordinal = (l: LinhaContrato) =>
  l.incluidas === null ? String(l.revisoes.length) : `${l.revisoes.length} de ${l.incluidas}`;

/** O que o contrato previa e o que aconteceu, por disciplina, com a causa de cada desvio (SPEC 183). */
export function ContratoXExecucao({ projetoId, disciplinas, canEdit, onPrepararAditivo }: Props) {
  const { data: revisoes = [], isPending, error } = useRevisoesDoProjeto(projetoId);
  const linhas = useMemo(() => compararComContrato(disciplinas, revisoes), [disciplinas, revisoes]);
  const causas = contarCausas(revisoes);
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const aberta = linhas.find((l) => l.id === abertaId);

  if (disciplinas.length === 0) return null;

  const colunas: ColumnDef<LinhaContrato>[] = [
    { key: "nome", header: "Disciplina", className: "font-medium", mobile: "title", cell: (l) => l.nome },
    { key: "revisoes", header: "Revisões", className: "tabular-nums", mobile: "trailing", cell: ordinal },
    {
      key: "prazo",
      header: "Combinado / previsto",
      className: "whitespace-nowrap tabular-nums text-muted-foreground",
      cell: (l) =>
        `${l.combinado ? formatDateShort(l.combinado) : "-"} / ${l.previsto ? formatDateShort(l.previsto) : "-"}`,
    },
    {
      key: "mudou",
      header: "Última mudança",
      className: "max-w-xs",
      mobile: "subtitle",
      cell: (l) => (
        <span className="line-clamp-2 text-muted-foreground">{l.revisoes.at(-1)?.motivo ?? "Nenhuma revisão"}</span>
      ),
    },
    {
      key: "situacao",
      header: "Situação",
      mobile: "badge",
      cell: (l) => <PontoStatus tom={l.situacao.tom}>{l.situacao.texto}</PontoStatus>,
    },
  ];

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">Contrato e execução</h3>
      <DataTable
        columns={colunas}
        data={{ rows: linhas, isPending, error }}
        rowKey={(l) => l.id}
        onRowClick={(l) => setAbertaId(l.id)}
        emptyMessage="Nenhuma disciplina."
        density="compact"
      />
      {revisoes.length > 0 && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm" aria-label="Revisões por causa">
          {CAUSAS.map((c) => (
            <Contagem key={c.value} rotulo={c.label} total={causas[c.value]} />
          ))}
          {causas.sem > 0 && <Contagem rotulo="Sem causa definida" total={causas.sem} />}
        </dl>
      )}
      {aberta && (
        <RevisoesDialog
          key={aberta.id}
          linha={aberta}
          projetoId={projetoId}
          canEdit={canEdit}
          onPrepararAditivo={
            onPrepararAditivo &&
            ((r) => {
              setAbertaId(null);
              onPrepararAditivo({
                disciplinaId: aberta.id,
                descricao: `Revisão adicional: ${aberta.nome}`,
                motivo: `${r.motivo} (solicitada em ${formatDate(r.solicitadaEm)})`,
              });
            })
          }
          onClose={() => setAbertaId(null)}
        />
      )}
    </section>
  );
}

function Contagem({ rotulo, total }: { rotulo: string; total: number }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium tabular-nums">{total}</dd>
    </div>
  );
}

function RevisoesDialog({
  linha,
  projetoId,
  canEdit,
  onPrepararAditivo,
  onClose,
}: {
  linha: LinhaContrato;
  projetoId: string;
  canEdit: boolean;
  onPrepararAditivo?: (r: RevisaoDoProjeto) => void;
  onClose: () => void;
}) {
  const [limite, setLimite] = useState(linha.incluidas === null ? "" : String(linha.incluidas));
  const definirCausa = useDefinirCausa(projetoId);
  const definirLimite = useDefinirRevisoesIncluidas();
  const numero = limite.trim() === "" ? null : Number(limite);
  const valido = numero === null || (Number.isInteger(numero) && numero >= 0 && numero <= 99);

  const classificar = async (revisaoId: string, causa: CausaRevisao) => {
    try {
      await definirCausa.mutateAsync({ revisaoId, causa });
    } catch (e) {
      toast.error("Causa não registrada", { description: getSafeErrorMessage(e) });
    }
  };

  const salvar = async () => {
    if (numero === linha.incluidas) return onClose();
    try {
      await definirLimite.mutateAsync({ disciplinaId: linha.id, incluidas: numero });
      toast.success("Limite de revisões atualizado");
      onClose();
    } catch (e) {
      toast.error("Limite não atualizado", { description: getSafeErrorMessage(e) });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={linha.nome}
      description="Revisões feitas e o que o contrato incluía. Quem decide se é cobrável é você."
      onSubmit={() => void salvar()}
      isPending={definirLimite.isPending}
      submitDisabled={!canEdit || !valido}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="revisoes-incluidas">Revisões incluídas no contrato</Label>
          <Input
            id="revisoes-incluidas"
            type="number"
            min={0}
            max={99}
            value={limite}
            onChange={(e) => setLimite(e.target.value)}
            disabled={!canEdit}
            placeholder="Não informado"
            className="w-40"
          />
        </div>

        {linha.revisoes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma revisão registrada nesta disciplina.</p>
        ) : (
          <ol className="divide-y rounded-md border">
            {linha.revisoes.map((r, i) => (
              <li key={r.id} className="space-y-2 px-3 py-3 text-sm">
                <p>
                  <span className="font-medium">Revisão {i + 1}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatDate(r.solicitadaEm)}
                    {!r.concluidaEm && " · em aberto"}
                    {linha.incluidas !== null && i >= linha.incluidas && " · além do contrato"}
                  </span>
                </p>
                <p className="text-muted-foreground">{r.motivo}</p>
                <EscolhaChips
                  ariaLabel={`Causa da revisão ${i + 1}`}
                  opcoes={CAUSAS}
                  value={r.causa}
                  onChange={(v) => void classificar(r.id, v as CausaRevisao)}
                  disabled={!canEdit || definirCausa.isPending}
                />
                {canEdit && onPrepararAditivo && r.causa === "cliente" && (
                  <Button type="button" variant="outline" size="sm" onClick={() => onPrepararAditivo(r)}>
                    Preparar aditivo
                  </Button>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </FormDialog>
  );
}
