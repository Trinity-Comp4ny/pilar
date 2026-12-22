import { useMemo, useState } from "react";
import { Columns3, List, MessageSquareWarning, NotebookText, Plus } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { FilterBar, FilterClear, FilterSelect } from "@/components/filters/FilterBar";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateLocal } from "@/lib/businessDays";
import { formatDateShort } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { useApontamentoMutations, useApontamentos } from "@/pages/projetos/hooks/useApontamentos";
import {
  codigo,
  COLUNAS,
  estaVencido,
  filtrarApontamentos,
  PRIORIDADE_ORDEM,
  prioridadeDef,
  RECORTES,
  SITUACAO,
  type Apontamento,
  type FiltroApontamentos,
} from "@/pages/projetos/lib/apontamentos";
import { ApontamentoDialog } from "./ApontamentoDialog";
import { AtasDoProjeto } from "./AtasDoProjeto";
import { ApontamentoPainel } from "./ApontamentoPainel";

type Visao = "lista" | "quadro" | "atas";
const VISOES: ViewOption<Visao>[] = [
  { value: "lista", label: "Lista", icon: List },
  { value: "quadro", label: "Quadro", icon: Columns3 },
  { value: "atas", label: "Atas", icon: NotebookText },
];
const SEM_FILTRO: FiltroApontamentos = { recorte: null, disciplina: "todas", responsavel: "todos", busca: "" };

interface Props {
  projetoId: string;
  disciplinas: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  canEdit: boolean;
  onAbrirEscopo: () => void;
}

/** Coordenação técnica do projeto (SPEC 186): pendências entre disciplinas com dono, prazo e histórico. */
export function CoordenacaoTab({ projetoId, disciplinas, pessoas, canEdit, onAbrirEscopo }: Props) {
  const { role } = usePermissions();
  const coordena = role === "admin" || role === "ultra_admin" || role === "coordenador";
  const consulta = useApontamentos(projetoId);
  const { cobrar } = useApontamentoMutations(projetoId);
  const [filtro, setFiltro] = useState(SEM_FILTRO);
  const [visao, setVisao] = useState<Visao>("lista");
  const [abertoId, setAbertoId] = useState<string | null>(null);
  /** `true` cria; um id edita. */
  const [formulario, setFormulario] = useState<true | string | null>(null);
  const hoje = formatDateLocal(new Date());

  const todos = useMemo(() => consulta.data ?? [], [consulta.data]);
  const lista = useMemo(() => filtrarApontamentos(todos, filtro, hoje), [todos, filtro, hoje]);
  const nomeDisciplina = (id: string) => disciplinas.find((d) => d.id === id)?.nome ?? "Disciplina";
  const nomePessoa = (id: string | null) =>
    id ? (pessoas.find((p) => p.id === id)?.nome ?? "Fora da equipe") : "A definir";
  const disciplinasDe = (a: Apontamento) =>
    a.apontamento_disciplinas.map((d) => nomeDisciplina(d.disciplina_id)).join(", ");
  const vencidos = todos.filter((a) => estaVencido(a, hoje));
  const muda = (patch: Partial<FiltroApontamentos>) => setFiltro((f) => ({ ...f, ...patch }));
  const ativos =
    Number(!!filtro.recorte) +
    Number(filtro.disciplina !== "todas") +
    Number(filtro.responsavel !== "todos") +
    Number(!!filtro.busca);

  const enviarCobranca = async () => {
    try {
      const n = await cobrar.mutateAsync();
      if (n) toast.success(n === 1 ? "1 responsável avisado na Pilar" : `${n} avisos enviados na Pilar`);
      else toast("Ninguém para avisar agora", { description: "Quem tem acesso à Pilar já foi avisado hoje." });
    } catch (e) {
      toast.error("Nenhum aviso saiu", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
  };

  if (consulta.isPending) return <Esqueleto forma="tabela" linhas={5} />;

  const aberto = todos.find((a) => a.id === abertoId);
  const formularioAberto = formulario !== null && (
    <ApontamentoDialog
      projetoId={projetoId}
      apontamento={todos.find((a) => a.id === formulario)}
      disciplinas={disciplinas}
      pessoas={pessoas}
      onFechar={() => setFormulario(null)}
    />
  );

  const seletor = <ViewSwitcher options={VISOES} value={visao} onChange={setVisao} ariaLabel="Ver como" />;

  if (visao === "atas") {
    return (
      <div className="space-y-4">
        {seletor}
        <AtasDoProjeto
          projetoId={projetoId}
          hoje={hoje}
          apontamentos={todos}
          disciplinas={disciplinas}
          pessoas={pessoas}
          canEdit={canEdit}
          coordena={coordena}
          onAbrirApontamento={(id) => {
            setVisao("lista");
            setAbertoId(id);
          }}
        />
      </div>
    );
  }

  if (!consulta.isError && todos.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={MessageSquareWarning}
          title="Nenhum apontamento ainda"
          description={
            disciplinas.length
              ? "Registre o que uma disciplina precisa resolver com outra. Cada apontamento tem dono, prazo e histórico."
              : "Cadastre as disciplinas do projeto antes de registrar apontamentos entre elas."
          }
          action={
            canEdit && disciplinas.length
              ? { label: "Novo apontamento", onClick: () => setFormulario(true) }
              : undefined
          }
        >
          {canEdit && disciplinas.length > 0 && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setVisao("atas")}>
              Começar por uma ata
            </Button>
          )}
        </EmptyState>
        {formularioAberto}
      </Card>
    );
  }

  const prazo = (a: Apontamento) => (
    <span className={cn("tabular-nums", estaVencido(a, hoje) && "text-danger-strong")}>
      {a.prazo ? formatDateShort(a.prazo) : "Sem prazo"}
      {estaVencido(a, hoje) && " · vencido"}
    </span>
  );

  const colunas: ColumnDef<Apontamento>[] = [
    {
      key: "titulo",
      header: "Apontamento",
      mobile: "title",
      getSortValue: (a) => a.numero,
      cell: (a) => (
        <div className="min-w-0 max-w-md">
          <p className="truncate font-medium">{a.titulo}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[codigo(a.numero), a.local].filter(Boolean).join(" · ")}
          </p>
        </div>
      ),
    },
    {
      key: "prioridade",
      header: "Prioridade",
      getSortValue: (a) => PRIORIDADE_ORDEM[a.prioridade],
      cell: (a) => <PontoStatus tom={prioridadeDef(a.prioridade).tom}>{prioridadeDef(a.prioridade).label}</PontoStatus>,
    },
    {
      key: "situacao",
      header: "Situação",
      mobile: "badge",
      cell: (a) => <PontoStatus tom={SITUACAO[a.situacao].tom}>{SITUACAO[a.situacao].label}</PontoStatus>,
    },
    { key: "disciplinas", header: "Disciplinas", mobile: "subtitle", cell: disciplinasDe },
    { key: "responsavel", header: "Responsável", cell: (a) => nomePessoa(a.responsavel_id) },
    {
      key: "prazo",
      header: "Prazo",
      align: "end",
      mobile: "trailing",
      getSortValue: (a) => a.prazo ?? "9999",
      cell: prazo,
    },
  ];

  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Filtrar por situação"
        className="flex divide-x overflow-x-auto rounded-xl border bg-card scrollbar-none"
      >
        {RECORTES.map((r) => {
          const marcado = filtro.recorte === r.value;
          return (
            <button
              key={r.value}
              type="button"
              aria-pressed={marcado}
              onClick={() => muda({ recorte: marcado ? null : r.value })}
              className={cn(
                "min-w-28 flex-1 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                marcado && "bg-muted"
              )}
            >
              <span className="block text-xs text-muted-foreground">{r.label}</span>
              <span className="block text-xl font-semibold tabular-nums">
                {todos.filter((a) => r.vale(a, hoje)).length}
              </span>
              <span className="hidden text-xs text-muted-foreground sm:block">{r.apoio}</span>
            </button>
          );
        })}
      </div>

      {coordena && canEdit && vencidos.length > 0 && (
        <Card className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {vencidos.length === 1
                ? "1 apontamento passou do prazo"
                : `${vencidos.length} apontamentos passaram do prazo`}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {vencidos.map((a) => `${codigo(a.numero)} (${nomePessoa(a.responsavel_id)})`).join(" · ")}
            </p>
          </div>
          <Button variant="outline" size="sm" loading={cobrar.isPending} onClick={() => void enviarCobranca()}>
            Avisar responsáveis
          </Button>
        </Card>
      )}

      <Card className="overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <div className="flex flex-col-reverse gap-1 md:flex-row md:items-center md:border-b md:pr-4">
          <FilterBar className="min-w-0 flex-1 px-0 md:px-4">
            <Input
              type="search"
              aria-label="Buscar apontamento"
              placeholder="Buscar"
              value={filtro.busca}
              onChange={(e) => muda({ busca: e.target.value })}
              className="h-9 w-40 shrink-0"
            />
            <FilterSelect
              label="Disciplina"
              value={filtro.disciplina}
              emptyValue="todas"
              onChange={(v) => muda({ disciplina: v })}
              options={[
                { value: "todas", label: "Todas" },
                ...disciplinas.map((d) => ({ value: d.id, label: d.nome })),
              ]}
            />
            <FilterSelect
              label="Responsável"
              value={filtro.responsavel}
              emptyValue="todos"
              onChange={(v) => muda({ responsavel: v })}
              options={[
                { value: "todos", label: "Todos" },
                { value: "sem", label: "A definir" },
                ...pessoas
                  .filter((p) => todos.some((a) => a.responsavel_id === p.id))
                  .map((p) => ({ value: p.id, label: p.nome })),
              ]}
            />
            <FilterClear count={ativos} onClick={() => setFiltro(SEM_FILTRO)} />
          </FilterBar>
          <div className="flex shrink-0 items-center justify-between gap-2">
            {seletor}
            {canEdit && (
              <Button variant="brand" size="sm" onClick={() => setFormulario(true)}>
                <Plus className="h-4 w-4" aria-hidden />
                Novo apontamento
              </Button>
            )}
          </div>
        </div>

        {visao === "lista" || consulta.isError ? (
          <DataTable
            columns={colunas}
            data={{ rows: lista, isPending: false, error: consulta.error }}
            rowKey={(a) => a.id}
            rowLabel={(a) => `Abrir ${codigo(a.numero)}, ${a.titulo}`}
            onRowClick={(a) => setAbertoId(a.id)}
            emptyMessage="Nenhum apontamento com esses filtros."
          />
        ) : (
          <div className="flex gap-3 overflow-x-auto py-4 md:px-4">
            {COLUNAS.map((c) => {
              const cartoes = lista.filter((a) => c.situacoes.includes(a.situacao));
              return (
                <section key={c.titulo} aria-label={c.titulo} className="w-60 shrink-0 space-y-2 xl:w-auto xl:flex-1">
                  <h3 className="flex justify-between px-1 text-xs font-medium text-muted-foreground">
                    {c.titulo} <span className="tabular-nums">{cartoes.length}</span>
                  </h3>
                  {cartoes.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAbertoId(a.id)}
                      className="w-full space-y-2 rounded-lg border bg-card p-3 text-left text-sm transition-colors hover:border-black/20 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="block text-xs text-muted-foreground">{codigo(a.numero)}</span>
                      <span className="block font-medium">{a.titulo}</span>
                      <span className="block text-xs text-muted-foreground">{disciplinasDe(a)}</span>
                      <span className="flex items-center justify-between gap-2 text-xs">
                        <PontoStatus tom={prioridadeDef(a.prioridade).tom} className="text-xs">
                          {prioridadeDef(a.prioridade).label}
                        </PontoStatus>
                        {prazo(a)}
                      </span>
                    </button>
                  ))}
                </section>
              );
            })}
          </div>
        )}
      </Card>

      {aberto && (
        <ApontamentoPainel
          key={aberto.id}
          projetoId={projetoId}
          apontamento={aberto}
          hoje={hoje}
          canEdit={canEdit}
          coordena={coordena}
          nomeDisciplina={nomeDisciplina}
          nomePessoa={nomePessoa}
          onEditar={() => setFormulario(aberto.id)}
          onAbrirEscopo={() => {
            setAbertoId(null);
            onAbrirEscopo();
          }}
          onFechar={() => setAbertoId(null)}
        />
      )}
      {formularioAberto}
    </div>
  );
}
