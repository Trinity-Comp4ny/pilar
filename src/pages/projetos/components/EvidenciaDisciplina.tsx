import type { Evidencia } from "@/hooks/useConfirmacoes";
import { haQuanto, nomeDaFonte, resumoArquivos, RESPOSTAS, type Resposta } from "@/lib/confirmacao";
import { formatDateShort } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";

/** O que a fonte mostrou: pasta ligada, última mudança. Fato, nunca diagnóstico. */
export function EvidenciaArquivo({ e }: { e: Evidencia | undefined }) {
  if (!e?.fonte) return <p className="text-xs text-muted-foreground">Sem pasta ligada</p>;
  return (
    <div className="min-w-0 text-xs">
      <p className={cn("truncate", e.arquivo_sem_resposta ? "font-medium text-foreground" : "text-ink-soft")}>
        {e.arquivo_em ? resumoArquivos(e.arquivos_novos, e.arquivos_alterados) : "Nenhuma mudança vista"}
      </p>
      <p className="truncate text-muted-foreground">
        {nomeDaFonte(e.fonte)}
        {e.arquivo_em && ` · ${haQuanto(e.arquivo_em)}`}
        {!e.leitura_ok && " · leitura falhou"}
      </p>
    </div>
  );
}

/** Quem confirmou a situação por último e há quanto tempo. */
export function UltimaConfirmacao({ e }: { e: Evidencia | undefined }) {
  if (e?.pedido_id) {
    return (
      <div className="min-w-0 text-xs">
        <p className="truncate text-foreground">Pedido a {e.pedido_a ?? "responsável"}</p>
        <p className="text-muted-foreground">{haQuanto(e.pedido_em)}</p>
      </div>
    );
  }
  if (!e?.confirmado_em) {
    return <p className="text-xs text-muted-foreground">{e?.sem_confirmacao ? "Sem confirmação" : "—"}</p>;
  }
  return (
    <div className="min-w-0 text-xs">
      <p className="truncate text-foreground">
        {RESPOSTAS[e.resposta as Resposta] ?? "Confirmada"}
        {e.previsao && !e.previsao_aplicada && ` · prevê ${formatDateShort(e.previsao)}`}
      </p>
      <p className={cn("truncate", e.sem_confirmacao ? "text-warning-strong" : "text-muted-foreground")}>
        {[e.confirmado_por, haQuanto(e.confirmado_em)].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}
