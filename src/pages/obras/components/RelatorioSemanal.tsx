import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RowActions } from "@/components/data/RowActions";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { useObraRdos } from "@/pages/obras/hooks/useObraRdo";
import { useObraTarefas } from "@/pages/obras/hooks/useObraTarefas";
import {
  useRelatoriosObra,
  useRetirarRelatorioObra,
  useSalvarRelatorioObra,
  type RelatorioObra,
} from "@/pages/obras/hooks/useRelatoriosObra";
import { montarRelatorioSemanal } from "@/pages/obras/lib/relatorioSemanal";

const situacao = (r: RelatorioObra) =>
  r.retirada_em
    ? ({ tom: "neutral", texto: "Retirado" } as const)
    : r.vista_em
      ? ({ tom: "positive", texto: `Aberto em ${formatDateTime(r.vista_em)}` } as const)
      : ({ tom: "warning", texto: "Ainda não aberto" } as const);

/**
 * Relatório da semana (SPEC 201): o rascunho sai do diário e das tarefas, a pessoa ajusta aqui mesmo
 * e envia ao portal. Nada vai sozinho.
 */
export function RelatorioSemanal({ obraId, noPortal }: { obraId: string; noPortal: boolean }) {
  const rdos = useObraRdos(obraId);
  const tarefas = useObraTarefas(obraId);
  const relatorios = useRelatoriosObra(obraId);
  const sugestao = useMemo(
    () => (rdos.data && tarefas.data ? montarRelatorioSemanal(rdos.data, tarefas.data) : null),
    [rdos.data, tarefas.data]
  );

  if (rdos.isError || tarefas.isError || relatorios.isError) {
    return <p className="text-sm text-danger-strong">Não foi possível montar o relatório da semana.</p>;
  }
  if (!sugestao || !relatorios.data)
    return <Esqueleto forma="texto" linhas={5} label="Montando o relatório da semana" />;

  const { rascunho, enviados } = relatorios.data;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
      <Editor
        // Enviou: o próximo texto começa do diário de novo.
        key={enviados[0]?.id ?? "primeiro"}
        obraId={obraId}
        noPortal={noPortal}
        guardado={rascunho?.texto ?? null}
        sugestao={sugestao.texto}
        dias={sugestao.dias}
        avanco={sugestao.avanco}
      />
      <Enviados obraId={obraId} enviados={enviados} />
    </div>
  );
}

function Editor({
  obraId,
  noPortal,
  guardado,
  sugestao,
  dias,
  avanco,
}: {
  obraId: string;
  noPortal: boolean;
  guardado: string | null;
  sugestao: string;
  dias: number;
  avanco: number | null;
}) {
  const salvar = useSalvarRelatorioObra(obraId);
  /** null = ainda não mexeu: acompanha o que está guardado ou a sugestão do dia. */
  const [editado, setEditado] = useState<string | null>(null);
  const texto = editado ?? guardado ?? sugestao;
  const vazio = !texto.trim();

  const enviar = async (publicar: boolean) => {
    try {
      await salvar.mutateAsync({ texto, publicar });
      setEditado(null);
      toast.success(publicar ? "Relatório enviado ao portal" : "Rascunho guardado");
    } catch (e) {
      toast.error(publicar ? "Relatório não enviado" : "Rascunho não guardado", {
        description: getRpcErrorMessage(e, "Tente de novo."),
      });
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-labelledby="rel-semana">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="rel-semana" className="text-sm font-semibold text-ink">
          Relatório da semana
        </h3>
        <p className="text-xs text-muted-foreground">
          {[
            dias === 0 ? "Nenhum dia registrado" : dias === 1 ? "1 dia registrado" : `${dias} dias registrados`,
            avanco !== null && `${avanco}% das tarefas`,
            guardado !== null && "rascunho guardado",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <Textarea
        aria-label="Texto do relatório"
        rows={12}
        maxLength={4000}
        value={texto}
        onChange={(e) => setEditado(e.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        {noPortal
          ? "Montado com o diário e as tarefas. O cliente lê exatamente o que estiver aqui. Ocorrências, pendências e valores ficam de fora."
          : "Esta obra não aparece no portal. Ligue o portal em Editar obra para enviar daqui."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="brand"
          size="sm"
          loading={salvar.isPending}
          disabled={vazio || !noPortal}
          onClick={() => void enviar(true)}
        >
          Enviar ao cliente
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={vazio || salvar.isPending || texto === guardado}
          onClick={() => void enviar(false)}
        >
          Guardar rascunho
        </Button>
        {texto !== sugestao && (
          <Button variant="ghost" size="sm" onClick={() => setEditado(sugestao)}>
            Refazer com o diário de hoje
          </Button>
        )}
      </div>
    </section>
  );
}

function Enviados({ obraId, enviados }: { obraId: string; enviados: RelatorioObra[] }) {
  const retirar = useRetirarRelatorioObra(obraId);
  const [aberto, setAberto] = useState<string | null>(null);
  const [retirando, setRetirando] = useState<RelatorioObra | null>(null);

  const confirmar = async () => {
    try {
      await retirar.mutateAsync(retirando!.id);
      toast.success("Relatório retirado do portal");
    } catch (e) {
      toast.error("O relatório continua no portal", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
    setRetirando(null);
  };

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-labelledby="rel-enviados">
      <h3 id="rel-enviados" className="text-sm font-semibold text-ink">
        Enviados
      </h3>
      {enviados.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum relatório enviado ainda.</p>
      ) : (
        <ul className="divide-y divide-border">
          {enviados.map((r) => {
            const s = situacao(r);
            const titulo = r.texto.split("\n")[0];
            return (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    aria-expanded={aberto === r.id}
                    onClick={() => setAberto((a) => (a === r.id ? null : r.id))}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-sm font-medium text-ink">{titulo}</span>
                    <span className="block text-xs text-muted-foreground">
                      {`Enviado em ${formatDateTime(r.publicada_em)}${r.publicada_por_nome ? ` por ${r.publicada_por_nome}` : ""}`}
                    </span>
                    <PontoStatus tom={s.tom}>{s.texto}</PontoStatus>
                  </button>
                  {!r.retirada_em && (
                    <RowActions
                      label={titulo}
                      actions={[{ label: "Retirar do portal", onClick: () => setRetirando(r), destructive: true }]}
                    />
                  )}
                </div>
                {aberto === r.id && (
                  <p className={cn("mt-2 whitespace-pre-line text-sm", r.retirada_em && "text-muted-foreground")}>
                    {r.texto}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!retirando}
        onOpenChange={(open) => !open && setRetirando(null)}
        onConfirm={() => void confirmar()}
        loading={retirar.isPending}
        title="Retirar do portal?"
        itemName={retirando?.texto.split("\n")[0]}
        description="O cliente deixa de ver este relatório. Ele continua no histórico do escritório."
        confirmText="Retirar"
      />
    </section>
  );
}
