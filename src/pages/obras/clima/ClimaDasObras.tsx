import { createElement, useMemo, useState } from "react";
import { addDays } from "date-fns";
import { CloudRain, Wind } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { dataLocalIso } from "@/lib/registrosObra";
import { cn } from "@/lib/utils";
import { usePrevisao, useTarefasSensiveis, type TarefaSensivelDaObra } from "@/pages/obras/hooks/useAlertasClima";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import {
  alertasClimaTarefas,
  climaPorCodigo,
  cruzouModelos,
  DIAS_DE_AVISO,
  resumoDoAlerta,
  type AlertaClima,
  type DiaPrevisao,
} from "@/pages/obras/lib/clima";
import { corClima, diaMes, diaSemana, iconeClima } from "./visual";

/** Cada cartão busca uma previsão; o resto entra quando a pessoa pede. */
const POR_VEZ = 12;

/** A barra mostra a mesma conta do aviso; sem os quatro modelos, sobra a chance de chuva de um só. */
function medida(d: DiaPrevisao, cruzou: boolean) {
  if (!cruzou) return { altura: d.chuvaProb, texto: `${d.chuvaProb}%`, leitura: `${d.chuvaProb}% de chance` };
  if (!d.acordo) return { altura: 0, texto: "-", leitura: "sem dado" };
  const { modelos, total } = d.acordo;
  return { altura: (modelos / total) * 100, texto: `${modelos}/${total}`, leitura: `${modelos} de ${total} previsões` };
}

function BarrasDeChuva({ dias, emRisco }: { dias: DiaPrevisao[]; emRisco: ReadonlySet<string> }) {
  const cruzou = cruzouModelos(dias);
  return (
    <ol
      className="grid grid-cols-7 gap-1.5"
      aria-label={cruzou ? "Previsões que indicam chuva nos próximos 7 dias" : "Chance de chuva nos próximos 7 dias"}
    >
      {dias
        .map((d) => ({ ...d, ...medida(d, cruzou) }))
        .map((d) => (
          <li key={d.data} className="flex flex-col items-center gap-1 text-xs tabular-nums text-muted-foreground">
            <span>{diaSemana(d.data)}</span>
            <span aria-hidden className="flex h-10 w-full items-end overflow-hidden rounded-control bg-muted">
              <span
                className={cn("w-full", emRisco.has(d.data) ? "bg-attention" : "bg-info/60")}
                style={{ height: `${d.altura}%` }}
              />
            </span>
            <span aria-hidden className={cn(emRisco.has(d.data) && "font-medium text-attention-strong")}>
              {d.texto}
            </span>
            <span className="sr-only">{d.leitura}</span>
          </li>
        ))}
    </ol>
  );
}

function AvisoDaObra({ alertas, onVer }: { alertas: AlertaClima[]; onVer: () => void }) {
  const [primeiro, ...outros] = alertas;
  const Icone = primeiro.motivo === "vento" ? Wind : CloudRain;
  return (
    <div className="rounded-lg bg-attention-soft/50 p-3 text-sm">
      <p className="flex gap-2 text-ink">
        <Icone aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-attention-strong" />
        <span>
          <span className="font-medium">{primeiro.titulo}</span>: {resumoDoAlerta(primeiro)} {diaSemana(primeiro.data)}{" "}
          {diaMes(primeiro.data)}.{primeiro.motivo === "chuva" && ` ${primeiro.detalhe}.`}
          {outros.length > 0 &&
            ` Mais ${outros.length} ${outros.length === 1 ? "etapa" : "etapas"} em risco nos próximos dias.`}
        </span>
      </p>
      <Button variant="outline" size="sm" className="mt-2" onClick={onVer}>
        Ver cronograma
      </Button>
    </div>
  );
}

function CartaoDaObra({
  obra,
  tarefas,
  semTarefas,
  onAbrir,
}: {
  obra: ObraResumo;
  tarefas: ReadonlyArray<TarefaSensivelDaObra>;
  /** As etapas não carregaram: calar aqui passaria por "sem risco". */
  semTarefas: boolean;
  onAbrir: () => void;
}) {
  const navigate = useNavigate();
  const { data, isLoading } = usePrevisao(obra.latitude, obra.longitude);
  const alertas = useMemo(
    () => (data ? alertasClimaTarefas(tarefas, data.dias).sort((a, b) => a.data.localeCompare(b.data)) : []),
    [data, tarefas]
  );
  const emRisco = useMemo(() => new Set(alertas.map((a) => a.data)), [alertas]);

  const info = data && climaPorCodigo(data.atual.code);
  const hoje = data?.dias[0];

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-black/5 bg-white p-4" aria-label={obra.nome}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium text-ink">
            <button onClick={onAbrir} className="max-w-full truncate underline-offset-2 hover:underline">
              {obra.nome}
            </button>
          </h3>
          {obra.cidade && <p className="truncate text-xs text-muted-foreground">{obra.cidade}</p>}
        </div>
        {info &&
          createElement(iconeClima(info.categoria, data.atual.ehDia), {
            "aria-hidden": true,
            className: cn("h-6 w-6 shrink-0", corClima(info.categoria, data.atual.ehDia)),
          })}
      </div>

      {isLoading ? (
        <Skeleton className="h-32 w-full rounded-lg" />
      ) : !data || !info ? (
        <p className="text-sm text-muted-foreground">Não foi possível obter a previsão desta obra.</p>
      ) : (
        <>
          <div>
            <p className="text-3xl font-medium tracking-tight tabular-nums text-ink">{data.atual.temp}°</p>
            <p className="text-xs text-muted-foreground">
              {[info.label, `vento ${data.atual.vento} km/h`, hoje && `UV ${hoje.uvMax}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <BarrasDeChuva dias={data.dias.slice(0, 7)} emRisco={emRisco} />
          {alertas.length > 0 ? (
            <AvisoDaObra alertas={alertas} onVer={() => navigate(`/obras/${obra.id}?tab=cronograma`)} />
          ) : (
            <p className="text-xs text-muted-foreground">
              {semTarefas
                ? "Não deu para conferir as etapas do cronograma."
                : tarefas.length > 0 && !cruzouModelos(data.dias)
                  ? "Não deu para comparar as previsões agora. Volte daqui a pouco."
                  : tarefas.length > 0
                    ? "O tempo não atrapalha as etapas sensíveis dos próximos 7 dias."
                    : "Nenhuma etapa sensível ao clima marcada para os próximos 7 dias."}
            </p>
          )}
        </>
      )}
    </article>
  );
}

/** Um cartão por obra em aberto: previsão da semana cruzada com o cronograma (SPEC 216). */
export function ClimaDasObras({ obras, onAbrir }: { obras: ObraResumo[]; onAbrir: (obra: ObraResumo) => void }) {
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const agora = new Date();
  const { data, isLoading, isError } = useTarefasSensiveis(
    dataLocalIso(agora),
    dataLocalIso(addDays(agora, DIAS_DE_AVISO - 1))
  );

  const porObra = useMemo(() => {
    const mapa = new Map<string, TarefaSensivelDaObra[]>();
    for (const t of data ?? []) mapa.set(t.obra_id, [...(mapa.get(t.obra_id) ?? []), t]);
    return mapa;
  }, [data]);
  // Quem tem etapa sensível chegando vem primeiro: é onde o tempo pode mudar o plano.
  const ordenadas = useMemo(
    () => [...obras].sort((a, b) => Number(porObra.has(b.id)) - Number(porObra.has(a.id))),
    [obras, porObra]
  );

  if (isLoading) return <Skeleton className="h-72 w-full rounded-lg" />;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ordenadas.slice(0, mostrar).map((o) => (
          <CartaoDaObra
            key={o.id}
            obra={o}
            tarefas={porObra.get(o.id) ?? []}
            semTarefas={isError}
            onAbrir={() => onAbrir(o)}
          />
        ))}
      </div>
      {ordenadas.length > mostrar && (
        <Button variant="outline" onClick={() => setMostrar((n) => n + POR_VEZ)}>
          Mostrar mais obras
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        As barras mostram quantas das 4 previsões consultadas indicam chuva de 5 mm ou mais no dia. Com 2 delas, pode
        chover; com 3 ou 4, a chuva é provável. O aviso vale para as etapas marcadas como sensíveis ao clima no
        cronograma e também aparece em Pendências.
      </p>
    </div>
  );
}
