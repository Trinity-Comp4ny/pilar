import { Link } from "react-router-dom";
import { ParaResponder } from "@/components/confirmacao/ParaResponder";
import { useAgentesHistorico } from "@/hooks/useAgentesServicos";
import { useEventosAgenda, useStatusAgenda } from "@/hooks/useGoogleAgenda";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateLocal } from "@/lib/businessDays";
import { haQuanto } from "@/lib/confirmacao";
import { rotuloEvento } from "@/lib/servicosAgentes";
import { cn } from "@/lib/utils";
import type { PainelGestao } from "@/pages/inicio/hooks/usePainelGestao";
import { Bloco, LINHA, LISTA, Nada } from "./Bloco";
import { Decisoes } from "./Decisoes";

const LIMITE = 5;
/** Dias úteis de folga: obra sem diário por mais que isso merece um olhar. */
const DIAS_SEM_DIARIO = 3;

function prazo(dias: number): string {
  if (dias < 0) return `venceu há ${-dias} ${dias === -1 ? "dia" : "dias"}`;
  if (dias === 0) return "hoje";
  return dias === 1 ? "amanhã" : `em ${dias} dias`;
}

function Entregas({ data }: { data: PainelGestao }) {
  const itens = data.projetos.prazos15Dias.slice(0, LIMITE);
  return (
    <Bloco titulo="Próximas entregas" ver={{ rotulo: "Ver disciplinas", para: "/projetos/disciplinas" }}>
      {itens.length === 0 ? (
        <Nada>Nenhuma disciplina vence nos próximos 15 dias.</Nada>
      ) : (
        <ul className={LISTA}>
          {itens.map((p) => (
            <li key={p.disciplinaId}>
              <Link to={`/projetos/${p.projetoId}#disciplinas`} className={LINHA}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">
                    {p.disciplina}, {p.projeto}
                  </span>
                  <span className="block text-xs text-muted-foreground">{p.responsavel ?? "Sem responsável"}</span>
                </span>
                <span
                  className={cn("shrink-0 text-xs tabular-nums", p.dias < 0 ? "text-danger-strong" : "text-ink-soft")}
                >
                  {prazo(p.dias)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}

function ObrasEmExecucao({ data }: { data: PainelGestao }) {
  const { avancoPorObra, rdoPorObra } = data.obras;
  if (avancoPorObra.length === 0) return null;
  const diario = new Map(rdoPorObra.map((r) => [r.obraId, r.diasSemRdo]));
  return (
    <Bloco titulo="Obras em execução" ver={{ rotulo: "Ver todas", para: "/obras" }}>
      <ul className={LISTA}>
        {avancoPorObra.slice(0, LIMITE).map((o) => {
          const dias = diario.get(o.obraId) ?? null;
          const pct = Math.round(o.pct ?? 0);
          return (
            <li key={o.obraId}>
              <Link to={`/obras/${o.obraId}`} className={LINHA}>
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">{o.obra}</span>
                <span aria-hidden className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-muted sm:w-32">
                  <span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                </span>
                <span className="w-10 shrink-0 text-right text-sm tabular-nums text-foreground">{pct}%</span>
                <span
                  className={cn(
                    "w-28 shrink-0 text-right text-xs max-sm:hidden",
                    dias === null || dias > DIAS_SEM_DIARIO ? "text-danger-strong" : "text-muted-foreground"
                  )}
                >
                  {dias === null
                    ? "sem diário"
                    : dias === 0
                      ? "diário hoje"
                      : `diário há ${dias} ${dias === 1 ? "dia" : "dias"}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Bloco>
  );
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function AgendaDeHoje() {
  const { data: status } = useStatusAgenda();
  const conectado = !!status?.conectado;
  const { data: eventos } = useEventosAgenda(conectado);
  if (!conectado || !eventos) return null;
  const hoje = formatDateLocal(new Date());
  const doDia = eventos.filter((e) =>
    e.dia_inteiro ? e.inicio.slice(0, 10) === hoje : formatDateLocal(new Date(e.inicio)) === hoje
  );
  return (
    <Bloco titulo="Agenda de hoje" ver={{ rotulo: "Ver agenda", para: "/gestao/agenda" }}>
      {doDia.length === 0 ? (
        <Nada>Nada marcado para hoje.</Nada>
      ) : (
        <ul className={LISTA}>
          {doDia.slice(0, LIMITE).map((e) => (
            <li key={e.id} className="flex gap-3 px-4 py-2.5 text-sm">
              <span className="w-14 shrink-0 tabular-nums text-muted-foreground">
                {e.dia_inteiro ? "O dia" : hora(e.inicio)}
              </span>
              <span className="min-w-0 truncate text-foreground">{e.titulo}</span>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}

function FeitoPelaPilar() {
  const { data } = useAgentesHistorico({ servico: null, soFalhas: false });
  const linhas = (data?.pages[0] ?? []).slice(0, 4);
  if (linhas.length === 0) return null;
  return (
    <Bloco titulo="Feito pela Pilar" ver={{ rotulo: "Ver histórico", para: "/agentes?aba=historico" }}>
      <ul className={LISTA}>
        {linhas.map((l) => (
          <li key={l.id}>
            <Link to={l.link ?? "/agentes?aba=historico"} className={LINHA}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-foreground">{l.titulo}</span>
                <span className={cn("block text-xs", l.falha ? "text-danger-strong" : "text-muted-foreground")}>
                  {rotuloEvento(l.evento)}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{haQuanto(l.quando)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Bloco>
  );
}

/** Aba Hoje do Início (SPEC 179): o que pede a pessoa, o que vence e o que já foi feito. */
export function Hoje({ data }: { data: PainelGestao }) {
  const { can } = usePermissions();
  const agentes = can("ai_chat");
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {/* O bloco traz a própria margem inferior; aqui quem espaça é a coluna. */}
        <div className="empty:hidden [&>section]:mb-0">
          <ParaResponder />
        </div>
        {agentes && <Decisoes />}
        {can("obras") && <ObrasEmExecucao data={data} />}
      </div>
      <div className="space-y-4">
        {can("projetos") && <Entregas data={data} />}
        <AgendaDeHoje />
        {agentes && <FeitoPelaPilar />}
      </div>
    </div>
  );
}
