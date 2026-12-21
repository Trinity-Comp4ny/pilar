import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageSquare } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/EmptyState";
import { KPICard } from "@/components/KPICard";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { CATEGORIAS, rotuloDe } from "@/lib/chamado";
import { cn } from "@/lib/utils";
import {
  abertosNoPeriodo,
  contarFila,
  contarReabertos,
  formatarDuracao,
  porCategoria,
  porEmpresa,
  tempoDePrimeiraResposta,
  tempoDeResolucao,
  volumePorPeriodo,
  type ChamadoIndicavel,
  type Faixa,
  type Granularidade,
  type Grupo,
  type Reabertura,
} from "../chamadosIndicadores";
import { PRAZO_PRIMEIRA_RESPOSTA_H, resumirSla } from "../chamadosSla";

const chamados = (n: number) => `${n} ${n === 1 ? "chamado" : "chamados"}`;

function Secao({ titulo, legenda, children }: { titulo: string; legenda: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-sm font-semibold text-ink">{titulo}</h2>
        <p className="text-xs text-ink-muted">{legenda}</p>
      </div>
      {children}
    </section>
  );
}

const rotuloDaFaixa = (inicio: number, g: Granularidade) =>
  format(inicio, g === "mes" ? "MMM/yy" : "dd/MM", { locale: ptBR });

const nomeDaFaixa = (f: Faixa, g: Granularidade) => {
  const data = rotuloDaFaixa(f.inicio, g);
  return `${g === "semana" ? `Semana de ${data}` : data}: ${chamados(f.total)}`;
};

/** Série única: a cor não carrega identidade. O valor de cada barra sai no toque ou no foco. */
function Volume({ faixas, granularidade }: { faixas: Faixa[]; granularidade: Granularidade }) {
  const [ativa, setAtiva] = useState<number | null>(null);
  const maximo = Math.max(1, ...faixas.map((f) => f.total));
  const selecionada = faixas.find((f) => f.inicio === ativa) ?? faixas[faixas.length - 1];
  const unidade = { dia: "dia", semana: "semana", mes: "mês" }[granularidade];

  return (
    <Card className="rounded-2xl border border-black/5 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-semibold text-ink">Abertos por {unidade}</h3>
        <p aria-live="polite" className="text-xs tabular-nums text-ink-soft">
          {nomeDaFaixa(selecionada, granularidade)}
        </p>
      </div>
      <div className="mt-3 flex h-32 items-end gap-0.5 border-b border-black/10">
        {faixas.map((f) => (
          <button
            key={f.inicio}
            type="button"
            aria-label={nomeDaFaixa(f, granularidade)}
            onMouseEnter={() => setAtiva(f.inicio)}
            onFocus={() => setAtiva(f.inicio)}
            onClick={() => setAtiva(f.inicio)}
            className="group flex h-full min-w-0 flex-1 items-end justify-center focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className={cn(
                "w-full max-w-8 rounded-t bg-brand transition-opacity",
                selecionada.inicio === f.inicio ? "opacity-100" : "opacity-55 group-hover:opacity-100"
              )}
              style={{ height: f.total ? `${Math.max(4, (f.total / maximo) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-ink-muted">
        <span>{rotuloDaFaixa(faixas[0].inicio, granularidade)}</span>
        {faixas.length > 1 && <span>{rotuloDaFaixa(faixas[faixas.length - 1].inicio, granularidade)}</span>}
      </div>
    </Card>
  );
}

function Ranking({ titulo, grupos, limite = 8 }: { titulo: string; grupos: Grupo[]; limite?: number }) {
  const [todos, setTodos] = useState(false);
  const maximo = Math.max(1, ...grupos.map((g) => g.total));
  const visiveis = todos ? grupos : grupos.slice(0, limite);

  return (
    <Card className="rounded-2xl border border-black/5 bg-white p-4">
      <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
      <ul className="mt-3 space-y-2.5">
        {visiveis.map((g) => (
          <li key={g.chave}>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate text-ink">{g.rotulo}</span>
              <span className="shrink-0 tabular-nums text-ink-soft">
                {g.total}
                {g.abertos > 0 && <span className="text-ink-muted"> · {g.abertos} em aberto</span>}
              </span>
            </div>
            <div aria-hidden className="mt-1 h-1.5 rounded-full bg-muted">
              <div className="h-full rounded-full bg-brand" style={{ width: `${(g.total / maximo) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {grupos.length > limite && (
        <button
          type="button"
          onClick={() => setTodos((v) => !v)}
          className="mt-3 text-xs font-medium text-ink-soft underline underline-offset-2 hover:text-ink"
        >
          {todos ? "Mostrar menos" : `Ver todas (${grupos.length})`}
        </button>
      )}
    </Card>
  );
}

export function IndicadoresChamados({
  lista,
  periodoDias,
  agora,
  reaberturas,
  carregando,
  erro,
}: {
  /** Já recortada por empresa e categoria; o período é aplicado aqui. */
  lista: ChamadoIndicavel[];
  periodoDias: number | null;
  agora: number;
  /** Reaberturas registradas, de todos os chamados; o recorte é aplicado aqui. */
  reaberturas: Reabertura[] | null;
  carregando: boolean;
  erro: boolean;
}) {
  if (carregando) return <Esqueleto forma="painel" />;
  if (erro) return <EmptyState icon={MessageSquare} title="Não foi possível carregar os chamados" />;

  const fila = contarFila(lista);
  const doPeriodo = abertosNoPeriodo(lista, periodoDias, agora);
  const resposta = tempoDePrimeiraResposta(doPeriodo);
  const resolucao = tempoDeResolucao(doPeriodo);
  const sla = resumirSla(doPeriodo, agora);
  const slaFila = resumirSla(lista, agora);
  const reabertos = reaberturas ? contarReabertos(doPeriodo, reaberturas) : null;
  const volume = volumePorPeriodo(doPeriodo, periodoDias, agora);
  const sobre = (n: number) => (n ? `Sobre ${chamados(n)}` : "Nenhum chamado para medir");

  return (
    <div className="space-y-6">
      <Secao titulo="Fila agora" legenda="Situação atual de todos os chamados. O período não muda estes números.">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <KPICard density="compact" label="Novos" value={String(fila.novos)} />
          <KPICard
            density="compact"
            label="Abertos"
            value={String(fila.abertos)}
            subtitle={fila.emAtendimento ? `${fila.emAtendimento} em atendimento` : undefined}
          />
          <KPICard density="compact" label="Aguardando Pilar" value={String(fila.aguardandoPilar)} />
          <KPICard density="compact" label="Aguardando cliente" value={String(fila.aguardandoCliente)} />
          <KPICard density="compact" label="Resolvidos" value={String(fila.resolvidos)} />
          <KPICard density="compact" label="Encerrados" value={String(fila.encerrados)} />
        </div>
      </Secao>

      <Secao
        titulo="Atendimento"
        legenda={`${chamados(doPeriodo.length)} abertos no período. Tempos em horas corridas.`}
      >
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          <KPICard
            density="compact"
            label="1ª resposta (mediana)"
            value={formatarDuracao(resposta.mediana)}
            subtitle={sobre(resposta.amostra)}
          />
          <KPICard
            density="compact"
            label="1ª resposta (média)"
            value={formatarDuracao(resposta.media)}
            subtitle={sobre(resposta.amostra)}
          />
          <KPICard
            density="compact"
            label="Resolução (mediana)"
            value={formatarDuracao(resolucao.mediana)}
            subtitle={resolucao.amostra ? `Média ${formatarDuracao(resolucao.media)}` : sobre(0)}
          />
          <KPICard
            density="compact"
            label="Reabertos"
            value={reabertos ? String(reabertos.chamados) : "Sem dado"}
            subtitle={
              !reabertos
                ? "Não deu para ler as reaberturas"
                : doPeriodo.length
                  ? `${reabertos.reaberturas} ${reabertos.reaberturas === 1 ? "reabertura" : "reaberturas"} · de ${chamados(doPeriodo.length)}`
                  : sobre(0)
            }
          />
        </div>
      </Secao>

      <Secao
        titulo="Prazo de 1ª resposta"
        legenda={`Horas úteis: segunda a sexta, 8h às 18h. Urgente ${PRAZO_PRIMEIRA_RESPOSTA_H.urgente}h, alta ${PRAZO_PRIMEIRA_RESPOSTA_H.alta}h, normal ${PRAZO_PRIMEIRA_RESPOSTA_H.normal}h, baixa ${PRAZO_PRIMEIRA_RESPOSTA_H.baixa}h.`}
      >
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
          <KPICard
            density="compact"
            label="Respondidos no prazo"
            value={sla.percentualDentro === null ? "Sem dado" : `${sla.percentualDentro}%`}
            subtitle={sla.respondidos ? `${sla.dentro} de ${chamados(sla.respondidos)} no período` : sobre(0)}
          />
          <KPICard
            density="compact"
            label="Vencidos agora"
            value={String(slaFila.vencidos)}
            subtitle="Sem resposta e fora do prazo, em toda a fila"
          />
          <KPICard
            density="compact"
            label="Relógio parado"
            value={String(slaFila.pausados)}
            subtitle="Aguardando o cliente, sem resposta"
          />
        </div>
      </Secao>

      {volume.faixas.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="Nenhum chamado aberto no período"
          description="Troque o período, a empresa ou a categoria."
        />
      ) : (
        <>
          <Volume faixas={volume.faixas} granularidade={volume.granularidade} />
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <Ranking titulo="Por categoria" grupos={porCategoria(doPeriodo, (c) => rotuloDe(CATEGORIAS, c))} />
            <Ranking titulo="Por empresa" grupos={porEmpresa(doPeriodo)} />
          </div>
        </>
      )}

      <div className="space-y-1 text-xs text-ink-muted">
        <p className="font-medium text-ink-soft">Como ler</p>
        <p>
          A primeira resposta conta só a mensagem da Pilar enviada pelo app. Retorno por WhatsApp ou e-mail não fica
          registrado.
        </p>
        <p>
          O prazo de primeira resposta usa a prioridade atual do chamado e não desconta feriados. Chamado fechado sem
          resposta registrada não entra na conta.
        </p>
        <p>
          A resolução vale para fechado que teve resposta registrada
          {resolucao.foraDaConta > 0 && `; ${resolucao.foraDaConta} sem resposta ficaram de fora`}. Sem esse corte, o
          histórico entraria com data de fechamento artificial.
        </p>
        <p>
          Reaberto é o chamado que voltou de resolvido ou encerrado para aberto, por resposta do cliente ou por troca de
          situação. Só existe registro a partir de quando os eventos passaram a ser gravados; antes disso o número é
          zero, não ausência de reabertura.
        </p>
      </div>
    </div>
  );
}
