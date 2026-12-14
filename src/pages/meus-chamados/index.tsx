import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MessageSquare, Plus } from "lucide-react";
import { PilarPage } from "@/components/PilarPage";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useMeusChamados, type Chamado } from "@/hooks/useChamados";
import { usePageTitle } from "@/hooks/usePageTitle";
import { CATEGORIAS, iconeDaCategoria, rotuloDe } from "@/lib/chamado";
import { formatDate } from "@/lib/format";
import { toDataSourceResult } from "@/types/dataSource";
import { ConversaChamado } from "./ConversaChamado";

const FECHADOS = ["resolvido", "encerrado"];

export default function MeusChamados() {
  usePageTitle("Meus chamados");
  const query = useMeusChamados();
  const [filtro, setFiltro] = useState("abertos");
  const [abrindo, setAbrindo] = useState(false);
  // O chamado aberto mora na URL: é o que o aviso do sino manda.
  const [params, setParams] = useSearchParams();
  const abertoId = params.get("chamado");
  const abrir = (id: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (id) n.set("chamado", id);
        else n.delete("chamado");
        return n;
      },
      { replace: true }
    );

  const todos = useMemo(() => query.data ?? [], [query.data]);
  const visiveis = useMemo(
    () => todos.filter((c) => FECHADOS.includes(c.status_atendimento) === (filtro === "resolvidos")),
    [todos, filtro]
  );
  const aberto = todos.find((c) => c.id === abertoId) ?? null;

  const colunas: ColumnDef<Chamado>[] = [
    {
      key: "chamado",
      header: "Chamado",
      mobile: "title",
      cell: (c) => {
        const Icone = iconeDaCategoria(c.categoria);
        return (
          <div className="flex min-w-0 max-w-xl gap-2.5">
            <Icone size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-ink-soft" aria-hidden />
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">{c.titulo ?? c.descricao}</p>
              <p className="truncate text-xs text-ink-muted">
                <span className="tabular-nums">{c.protocolo}</span> · {rotuloDe(CATEGORIAS, c.categoria)}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "interacao",
      header: "Última interação",
      mobile: "trailing",
      getSortValue: (c) => c.ultima_interacao_em,
      cell: (c) => (
        <span className="whitespace-nowrap text-ink-soft">
          {formatDate(new Date(c.ultima_interacao_em).toLocaleDateString("en-CA"))}
        </span>
      ),
    },
    {
      key: "situacao",
      header: "Situação",
      mobile: "badge",
      getSortValue: (c) => c.status_atendimento,
      cell: (c) => <StatusBadge domain="atendimentoCliente" status={c.status_atendimento} />,
    },
  ];

  return (
    <PilarPage
      title="Meus chamados"
      actions={
        <Button variant="brand" size="sm" onClick={() => setAbrindo(true)}>
          <Plus size={14} aria-hidden /> Abrir chamado
        </Button>
      }
    >
      <EscolhaChips
        ariaLabel="Filtrar chamados"
        opcoes={[
          { value: "abertos", label: "Em aberto" },
          { value: "resolvidos", label: "Resolvidos" },
        ]}
        value={filtro}
        onChange={setFiltro}
      />

      <DataTable
        columns={colunas}
        data={toDataSourceResult<Chamado>({ data: visiveis, isLoading: query.isLoading, error: query.error })}
        rowKey={(c) => c.id}
        onRowClick={(c) => abrir(c.id)}
        defaultSortKey="interacao"
        defaultSortDir="desc"
        errorTitle="Não foi possível carregar seus chamados"
        emptyState={
          <EmptyState
            icon={MessageSquare}
            title={filtro === "abertos" ? "Nenhum chamado em aberto" : "Nenhum chamado resolvido"}
            description="Problema, dúvida ou sugestão: abra um chamado e acompanhe a resposta por aqui."
          />
        }
      />

      <Sheet open={!!aberto} onOpenChange={(o) => !o && abrir(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {aberto && <ConversaChamado key={aberto.id} chamado={aberto} />}
        </SheetContent>
      </Sheet>

      <FeedbackDialog
        open={abrindo}
        onOpenChange={(o) => {
          setAbrindo(o);
          if (!o) void query.refetch();
        }}
      />
    </PilarPage>
  );
}
