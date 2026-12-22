import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox } from "@/components/ui/checkbox";
import { FilterClear, FilterPopover } from "@/components/filters/FilterBar";
import { Building2, Calendar as CalendarIcon, ChevronDown, Clock, Layers, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { PROJECT_PRIORITY_CONFIG, PRIORITY_OPTIONS, type ProjectPriority } from "@/constants";
import { Recolhivel } from "@/components/motion/Recolhivel";

export type DeadlineFilter = "em_atraso" | "atencao" | "no_prazo";
export type DateField = "previsao" | "inicio" | "final";

export const DATE_FIELD_OPTIONS: { id: DateField; label: string }[] = [
  { id: "previsao", label: "Previsão" },
  { id: "inicio", label: "Início" },
  { id: "final", label: "Conclusão" },
];

/** Recorte rápido do topo: tudo, o que pede atenção ou só o que é da pessoa. */
export type RecorteProjetos = "todos" | "atencao" | "sem_confirmacao" | "sem_fonte" | "meus";

export interface ProjetosFilters {
  recorte: RecorteProjetos;
  search: string;
  pessoaIds: string[];
  prioridades: ProjectPriority[];
  clienteIds: string[];
  disciplinaIds: string[];
  deadlineStatus: DeadlineFilter[];
  dataCampo: DateField;
  dataInicio: string;
  dataFim: string;
}

export const EMPTY_FILTERS: ProjetosFilters = {
  recorte: "todos",
  search: "",
  pessoaIds: [],
  prioridades: [],
  clienteIds: [],
  disciplinaIds: [],
  deadlineStatus: [],
  dataCampo: "previsao",
  dataInicio: "",
  dataFim: "",
};

interface ProjetosFilterBarProps {
  pessoas: { id: string; nome: string }[];
  clientes: { id: string; nome: string }[];
  disciplinas: { id: string; nome: string }[];
  filters: ProjetosFilters;
  onChange: (filters: ProjetosFilters) => void;
  resultados?: number;
}

const DEADLINE_OPTIONS: { id: DeadlineFilter; label: string; dot: string }[] = [
  { id: "em_atraso", label: "Atrasado", dot: "bg-chart-danger" },
  { id: "atencao", label: "Atenção", dot: "bg-chart-warning" },
  { id: "no_prazo", label: "No prazo", dot: "bg-positive" },
];

export function ProjetosFilterBar({
  pessoas,
  clientes,
  disciplinas,
  filters,
  onChange,
  resultados,
}: ProjetosFilterBarProps) {
  // A busca de texto (filters.search) vive no PageHeader (spec 002); aqui ficam
  // só os filtros estruturados. "Limpar" continua zerando tudo, busca incluída.
  const filtroCount =
    filters.pessoaIds.length +
    filters.prioridades.length +
    filters.clienteIds.length +
    filters.disciplinaIds.length +
    filters.deadlineStatus.length +
    (filters.dataInicio ? 1 : 0) +
    (filters.dataFim ? 1 : 0);

  const totalActive = filtroCount + (filters.search ? 1 : 0);

  // Peças da toolbar padrão (SPEC 124): vão dentro de <FilterBar> na página.
  return (
    <>
      <FilterPopover
        count={filtroCount}
        resultados={resultados}
        onClear={() => onChange({ ...EMPTY_FILTERS, search: filters.search, recorte: filters.recorte })}
      >
        <FiltersPanel
          pessoas={pessoas}
          clientes={clientes}
          disciplinas={disciplinas}
          filters={filters}
          onChange={onChange}
        />
      </FilterPopover>
      <FilterClear count={totalActive} onClick={() => onChange({ ...EMPTY_FILTERS, recorte: filters.recorte })} />
    </>
  );
}

// ---------- Painel de filtros ----------
function FiltersPanel({
  pessoas,
  clientes,
  disciplinas,
  filters,
  onChange,
}: {
  pessoas: { id: string; nome: string }[];
  clientes: { id: string; nome: string }[];
  disciplinas: { id: string; nome: string }[];
  filters: ProjetosFilters;
  onChange: (filters: ProjetosFilters) => void;
}) {
  const togglePessoa = (id: string) =>
    onChange({
      ...filters,
      pessoaIds: filters.pessoaIds.includes(id)
        ? filters.pessoaIds.filter((p) => p !== id)
        : [...filters.pessoaIds, id],
    });

  const toggleCliente = (id: string) =>
    onChange({
      ...filters,
      clienteIds: filters.clienteIds.includes(id)
        ? filters.clienteIds.filter((c) => c !== id)
        : [...filters.clienteIds, id],
    });

  const toggleDisciplina = (id: string) =>
    onChange({
      ...filters,
      disciplinaIds: filters.disciplinaIds.includes(id)
        ? filters.disciplinaIds.filter((d) => d !== id)
        : [...filters.disciplinaIds, id],
    });

  const togglePrioridade = (p: ProjectPriority) =>
    onChange({
      ...filters,
      prioridades: filters.prioridades.includes(p)
        ? filters.prioridades.filter((x) => x !== p)
        : [...filters.prioridades, p],
    });

  const toggleDeadline = (d: DeadlineFilter) =>
    onChange({
      ...filters,
      deadlineStatus: filters.deadlineStatus.includes(d)
        ? filters.deadlineStatus.filter((x) => x !== d)
        : [...filters.deadlineStatus, d],
    });

  return (
    <div>
      {/* Prioridade */}
      <FilterSection title="Prioridade" count={filters.prioridades.length}>
        <div className="flex flex-wrap gap-1">
          {PRIORITY_OPTIONS.map((p) => {
            const active = filters.prioridades.includes(p);
            const dot = PROJECT_PRIORITY_CONFIG[p].dotColor;
            return (
              <button
                key={p}
                type="button"
                onClick={() => togglePrioridade(p)}
                className={cn(
                  "flex items-center gap-1.5 px-3 h-7 rounded-control text-xs border transition-colors",
                  active
                    ? "bg-brand text-ink border-brand"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted border-transparent"
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
                {PROJECT_PRIORITY_CONFIG[p].label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">Vale a prioridade da disciplina; sem ela, a do projeto.</p>
      </FilterSection>

      {/* Atraso */}
      <FilterSection title="Status de prazo" count={filters.deadlineStatus.length}>
        <div className="flex flex-wrap gap-1">
          {DEADLINE_OPTIONS.map((d) => {
            const active = filters.deadlineStatus.includes(d.id);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => toggleDeadline(d.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 h-7 rounded-control text-xs border transition-colors",
                  active
                    ? "bg-brand text-ink border-brand"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted border-transparent"
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", d.dot)} />
                {d.label}
              </button>
            );
          })}
        </div>
      </FilterSection>

      {/* Equipe */}
      <CheckboxSearchSection
        title="Equipe"
        icon={<Users className="h-3.5 w-3.5 text-muted-foreground" />}
        items={pessoas}
        selected={filters.pessoaIds}
        onToggle={togglePessoa}
        onClear={() => onChange({ ...filters, pessoaIds: [] })}
        searchPlaceholder="Buscar membro..."
        emptyText="Nenhum membro"
        clearLabel="Limpar equipe"
      />

      {/* Cliente */}
      <CheckboxSearchSection
        title="Cliente"
        icon={<Building2 className="h-3.5 w-3.5 text-muted-foreground" />}
        items={clientes}
        selected={filters.clienteIds}
        onToggle={toggleCliente}
        onClear={() => onChange({ ...filters, clienteIds: [] })}
        searchPlaceholder="Buscar cliente..."
        emptyText="Nenhum cliente"
        clearLabel="Limpar clientes"
      />

      {/* Disciplina */}
      <CheckboxSearchSection
        title="Disciplina"
        icon={<Layers className="h-3.5 w-3.5 text-muted-foreground" />}
        items={disciplinas}
        selected={filters.disciplinaIds}
        onToggle={toggleDisciplina}
        onClear={() => onChange({ ...filters, disciplinaIds: [] })}
        searchPlaceholder="Buscar disciplina..."
        emptyText="Nenhuma disciplina"
        clearLabel="Limpar disciplinas"
      />

      {/* Período */}
      <PeriodoSection filters={filters} onChange={onChange} />
    </div>
  );
}

function FilterSection({
  title,
  count,
  children,
  defaultOpen = true,
  icon,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
  icon?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/40 transition-colors"
      >
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-xs font-medium text-muted-foreground">{title}</span>
          {count !== undefined && count > 0 && (
            <span className="text-xs bg-brand text-ink rounded-tag px-1.5 py-0 min-w-[18px] tabular-nums">{count}</span>
          )}
        </div>
        <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      <Recolhivel aberto={open} className="px-4 pb-3">
        {children}
      </Recolhivel>
    </div>
  );
}

// Lista de busca + checkboxes dentro de uma FilterSection colapsável. Unifica o
// que antes eram três componentes idênticos (Equipe/Cliente/Disciplina). Não usa
// MultiSelectFilter de propósito: aquele é um Popover próprio e aninhá-lo dentro do
// popover de "Filtros" seria popover-dentro-de-popover (spec 025, Camada 1).
function CheckboxSearchSection({
  title,
  icon,
  items,
  selected,
  onToggle,
  onClear,
  searchPlaceholder,
  emptyText,
  clearLabel,
}: {
  title: string;
  icon: React.ReactNode;
  items: { id: string; nome: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  onClear: () => void;
  searchPlaceholder: string;
  emptyText: string;
  clearLabel: string;
}) {
  const [search, setSearch] = useState("");
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? items.filter((i) => i.nome.toLowerCase().includes(q)) : items;
  }, [items, search]);

  return (
    <FilterSection title={title} count={selected.length} icon={icon} defaultOpen={false}>
      <div className="space-y-2">
        <Input
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 text-xs"
        />
        <div className="max-h-48 overflow-y-auto -mx-1">
          {filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">{emptyText}</p>
          ) : (
            filtered.map((i) => (
              <label
                key={i.id}
                className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted cursor-pointer text-xs"
              >
                <Checkbox checked={selected.includes(i.id)} onCheckedChange={() => onToggle(i.id)} />
                <span className="truncate">{i.nome}</span>
              </label>
            ))
          )}
        </div>
        {selected.length > 0 && (
          <Button variant="ghost" size="xs" className="w-full" onClick={onClear}>
            {clearLabel}
          </Button>
        )}
      </div>
    </FilterSection>
  );
}

function PeriodoSection({
  filters,
  onChange,
}: {
  filters: ProjetosFilters;
  onChange: (filters: ProjetosFilters) => void;
}) {
  const hasDate = !!(filters.dataInicio || filters.dataFim);
  return (
    <FilterSection
      title="Período"
      count={hasDate ? 1 : 0}
      icon={<CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />}
      defaultOpen={false}
    >
      <div className="space-y-2">
        {/* Campo de data a considerar no intervalo */}
        <div className="flex flex-wrap gap-1">
          {DATE_FIELD_OPTIONS.map((opt) => {
            const active = filters.dataCampo === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ...filters, dataCampo: opt.id })}
                className={cn(
                  "px-3 h-7 rounded-control text-xs border transition-colors",
                  active
                    ? "bg-brand text-ink border-brand"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted border-transparent"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs uppercase text-muted-foreground">De</label>
            <DatePicker value={filters.dataInicio} onChange={(v) => onChange({ ...filters, dataInicio: v })} />
          </div>
          <div>
            <label className="text-xs uppercase text-muted-foreground">Até</label>
            <DatePicker
              value={filters.dataFim}
              onChange={(v) => onChange({ ...filters, dataFim: v })}
              minDate={filters.dataInicio || undefined}
            />
          </div>
        </div>
        <div className="flex gap-1.5">
          <Button
            variant="ghost"
            size="xs"
            className="flex-1"
            onClick={() => {
              const today = new Date();
              const in30 = new Date();
              in30.setDate(today.getDate() + 30);
              onChange({
                ...filters,
                dataInicio: today.toISOString().slice(0, 10),
                dataFim: in30.toISOString().slice(0, 10),
              });
            }}
          >
            <Clock className="h-3 w-3 mr-1" /> Próximos 30d
          </Button>
          {hasDate && (
            <Button variant="ghost" size="xs" onClick={() => onChange({ ...filters, dataInicio: "", dataFim: "" })}>
              Limpar
            </Button>
          )}
        </div>
      </div>
    </FilterSection>
  );
}
