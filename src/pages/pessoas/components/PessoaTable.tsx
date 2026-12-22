import { RowActions } from "@/components/data/RowActions";
import { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageToolbar } from "@/components/PageSlots";
import { FilterBar, FilterSelect } from "@/components/filters/FilterBar";
import { AvatarStack } from "@/components/AvatarStack";
import { StatusBadge } from "@/components/StatusBadge";
import { Search, Trash2, Pencil, Users } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { CONTRACT_TYPE_LABELS, PESSOA_STATUS, type ContractType } from "@/constants";
import { ondeTrabalha, textoAtrasadas, textoSemana, type Carga } from "../lib/cargaDaEquipe";
import type { Pessoa } from "../types";

interface PessoaTableProps {
  pessoas: Pessoa[];
  isLoading: boolean;
  isAdmin: boolean;
  /** Trabalho aberto por pessoa; ausente enquanto carrega ou se a leitura falhou. */
  cargas?: Map<string, Carga>;
  onRowClick: (pessoa: Pessoa) => void;
  onEditClick: (pessoa: Pessoa, e?: React.MouseEvent) => void;
  onDeleteClick: (id: string) => void;
}

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const fuzzyMatch = (text: string, query: string) => {
  const q = normalize(query);
  if (!q) return true;
  const t = normalize(text);
  let ti = 0;
  for (const qc of q) {
    ti = t.indexOf(qc, ti);
    if (ti === -1) return false;
    ti++;
  }
  return true;
};

export function PessoaTable({
  pessoas,
  isLoading,
  isAdmin,
  cargas,
  onRowClick,
  onEditClick,
  onDeleteClick,
}: PessoaTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCargo, setFilterCargo] = useState("todos");

  // Dedup de cargos por valor normalizado ('Arquiteto' e 'arquiteto ' viram um).
  const cargos = useMemo(() => {
    const porNormalizado = new Map<string, string>();
    for (const p of pessoas) {
      const raw = (p.cargo ?? "").trim();
      if (!raw) continue;
      const key = normalize(raw);
      if (!porNormalizado.has(key)) porNormalizado.set(key, raw);
    }
    return Array.from(porNormalizado.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [pessoas]);

  const filteredPessoas = useMemo(() => {
    const term = searchTerm.trim();
    const matchesCargoFilter = (pessoa: Pessoa) =>
      filterCargo === "todos" || normalize((pessoa.cargo ?? "").trim()) === normalize(filterCargo.trim());

    return pessoas.filter((pessoa) => {
      if (!term) return matchesCargoFilter(pessoa);

      const cpfDigits = pessoa.cpf ? pessoa.cpf.replace(/\D/g, "") : "";
      const telDigits = pessoa.telefone ? pessoa.telefone.replace(/\D/g, "") : "";
      const termDigits = term.replace(/\D/g, "");

      const matchesText =
        fuzzyMatch(pessoa.nome, term) ||
        fuzzyMatch(pessoa.cargo ?? "", term) ||
        fuzzyMatch(pessoa.email ?? "", term) ||
        fuzzyMatch(pessoa.telefone ?? "", term) ||
        (!!termDigits && (cpfDigits.includes(termDigits) || telDigits.includes(termDigits)));

      return matchesText && matchesCargoFilter(pessoa);
    });
  }, [pessoas, searchTerm, filterCargo]);

  const semana = (p: Pessoa) => {
    const c = cargas?.get(p.id);
    if (!cargas) return null;
    return (
      <span className="whitespace-nowrap text-[13px] tabular-nums">
        <span className={c?.semana ? "text-foreground" : "text-muted-foreground"}>{textoSemana(c?.semana ?? 0)}</span>
        {!!c?.atrasadas && <span className="font-medium text-danger-strong"> · {textoAtrasadas(c.atrasadas)}</span>}
      </span>
    );
  };

  const columns: ColumnDef<Pessoa>[] = [
    {
      key: "nome",
      mobile: "title",
      header: "Pessoa",
      className: "font-medium",
      getSortValue: (p) => p.nome,
      cell: (p) => (
        <div className="flex items-center gap-3">
          <AvatarStack pessoas={[p.nome]} max={1} />
          <div className="min-w-0">
            <span className="flex items-center gap-2">
              {p.nome}
              {p.status && p.status !== PESSOA_STATUS.ATIVO && <StatusBadge domain="pessoa" status={p.status} />}
            </span>
            {p.cargo && (
              <span className="block truncate text-xs font-normal text-muted-foreground">{p.cargo.trim()}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "tipo",
      mobile: "subtitle",
      header: "Vínculo",
      className: "text-[13px] text-ink-soft",
      getSortValue: (p) => p.tipo_contrato,
      cell: (p) => (
        <>
          {CONTRACT_TYPE_LABELS[p.tipo_contrato as ContractType] || p.tipo_contrato}
          <span className="block md:hidden">{semana(p)}</span>
        </>
      ),
    },
    {
      key: "onde",
      header: "Trabalhando em",
      className: "text-[13px] text-ink-soft",
      getSortValue: (p) => (cargas?.get(p.id)?.projetos ?? 0) + (cargas?.get(p.id)?.obras ?? 0),
      cell: (p) => ondeTrabalha(cargas?.get(p.id)) ?? <span className="text-muted-foreground">—</span>,
    },
    {
      key: "semana",
      header: "Até domingo",
      getSortValue: (p) => (cargas?.get(p.id)?.semana ?? 0) + (cargas?.get(p.id)?.atrasadas ?? 0),
      cell: semana,
    },
    {
      key: "telefone",
      header: "Telefone",
      className: "hidden md:table-cell text-[13px] text-ink-soft",
      cell: (p) => p.telefone || <span className="text-muted-foreground">—</span>,
    },
    ...(isAdmin
      ? [
          {
            key: "acoes",
            header: <span className="sr-only">Ações</span>,
            align: "end" as const,
            cell: (p: Pessoa) => (
              <RowActions
                label={p.nome}
                actions={[
                  { label: "Editar", icon: Pencil, onClick: () => onEditClick(p) },
                  { label: "Excluir", icon: Trash2, destructive: true, onClick: () => onDeleteClick(p.id) },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  const emptyState =
    pessoas.length === 0 ? (
      <EmptyState icon={Users} title="Nenhum membro cadastrado" description="Adicione o primeiro membro da equipe." />
    ) : (
      <EmptyState
        icon={Users}
        title="Nenhum resultado encontrado"
        description="Tente ajustar a busca ou o filtro de cargo."
      />
    );

  return (
    <Card className="rounded-2xl border border-black/5 bg-white w-full flex flex-col flex-1 min-h-0 overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
      {/* Toolbar padrão (SPEC 124). Busca local: a página Equipe não controla o estado. */}
      <PageToolbar>
        <FilterBar
          end={
            <span className="text-xs text-muted-foreground tabular-nums">
              {filteredPessoas.length} de {pessoas.length}
            </span>
          }
        >
          <div className="relative w-[260px] shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Buscar membro"
              aria-label="Buscar por nome, cargo, email ou telefone"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 pl-9 rounded-md text-[13px]"
            />
          </div>
          <FilterSelect
            label="Cargo"
            value={filterCargo}
            emptyValue="todos"
            onChange={setFilterCargo}
            options={[{ value: "todos", label: "Todos os cargos" }, ...cargos.map((c) => ({ value: c, label: c }))]}
          />
        </FilterBar>
      </PageToolbar>
      <CardContent className="flex-1 min-h-0 flex flex-col p-0 pb-2">
        {/* A página é de altura fixa (main com overflow-y-hidden): o scroll vive
            aqui e a altura vem do flex, não de um calc() com número mágico que
            estourava no mobile (header + chip-nav + BottomNav) e cortava as
            últimas linhas. Mesmo padrão de clientes/fornecedores. */}
        <div className="overflow-x-auto overflow-y-auto w-full flex-1 min-h-0">
          <DataTable
            columns={columns}
            data={{ rows: filteredPessoas, isPending: isLoading }}
            rowKey={(p) => p.id}
            onRowClick={onRowClick}
            emptyState={emptyState}
            loadingRows={5}
          />
        </div>
      </CardContent>
    </Card>
  );
}
