import { lazy, Suspense, useState } from "react";
import { FileStack, Plus } from "lucide-react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import { useDocumentos } from "@/pages/projetos/hooks/useDocumentos";
import {
  atual,
  clienteVe,
  origem,
  RECORTES_DOCUMENTOS,
  SITUACAO_VERSAO,
  type Documento,
  type RecorteDocumentos,
} from "@/pages/projetos/lib/documentos";
import { DocumentoDialog } from "./DocumentoDialog";
import { DocumentoPainel } from "./DocumentoPainel";
import { PerguntarAoProjeto } from "./PerguntarAoProjeto";

const CompararRevisoes = lazy(() => import("./CompararRevisoes").then((m) => ({ default: m.CompararRevisoes })));

interface Props {
  projetoId: string;
  disciplinas: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  canEdit: boolean;
}

/** Lista mestra do projeto (SPEC 188): cada documento com versões, situação e uma única versão liberada. */
export function DocumentosTab({ projetoId, disciplinas, pessoas, canEdit }: Props) {
  const { role } = usePermissions();
  const coordena = role === "admin" || role === "ultra_admin" || role === "coordenador";
  const consulta = useDocumentos(projetoId);
  const [recorte, setRecorte] = useState<RecorteDocumentos>("todos");
  const [perguntando, setPerguntando] = useState(false);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [comparandoId, setComparandoId] = useState<string | null>(null);
  const [formulario, setFormulario] = useState<{ modo: "criar" | "editar" | "versao"; id?: string } | null>(null);

  if (consulta.isPending) return <Esqueleto forma="tabela" linhas={5} />;

  const todos = consulta.data ?? [];
  const aberto = todos.find((d) => d.id === abertoId);
  const nomeDisciplina = (d: Documento) =>
    disciplinas.find((x) => x.id === d.disciplina_id)?.nome ?? "Disciplina a definir";
  const pergunta = perguntando && <PerguntarAoProjeto projetoId={projetoId} onFechar={() => setPerguntando(false)} />;
  const dialogo = formulario && (
    <DocumentoDialog
      projetoId={projetoId}
      modo={formulario.modo}
      documento={todos.find((d) => d.id === formulario.id)}
      disciplinas={disciplinas}
      onFechar={() => setFormulario(null)}
    />
  );

  if (!consulta.isError && todos.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={FileStack}
          title="Nenhum documento ainda"
          description="Cadastre pranchas e memoriais com a revisão de cada um. Só a versão liberada pela coordenação chega ao cliente."
          action={canEdit ? { label: "Novo documento", onClick: () => setFormulario({ modo: "criar" }) } : undefined}
        >
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setPerguntando(true)}>
            Perguntar ao projeto
          </Button>
        </EmptyState>
        {dialogo}
        {pergunta}
      </Card>
    );
  }

  const comparando = todos.find((d) => d.id === comparandoId);
  if (comparando) {
    return (
      <Suspense fallback={<Esqueleto forma="detalhe" />}>
        <CompararRevisoes
          projetoId={projetoId}
          documento={comparando}
          disciplinas={disciplinas}
          pessoas={pessoas}
          canEdit={canEdit}
          onVoltar={() => setComparandoId(null)}
        />
      </Suspense>
    );
  }

  const colunas: ColumnDef<Documento>[] = [
    {
      key: "documento",
      header: "Documento",
      mobile: "title",
      getSortValue: (d) => d.codigo,
      cell: (d) => {
        const v = atual(d);
        return (
          <div className="min-w-0 max-w-md">
            <p className="truncate font-medium">{d.titulo}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[d.codigo, v && origem(v.url)].filter(Boolean).join(" · ")}
            </p>
          </div>
        );
      },
    },
    { key: "disciplina", header: "Disciplina", mobile: "subtitle", getSortValue: nomeDisciplina, cell: nomeDisciplina },
    { key: "versao", header: "Versão", mobile: "trailing", cell: (d) => atual(d)?.revisao ?? "Sem versão" },
    {
      key: "situacao",
      header: "Situação",
      mobile: "badge",
      cell: (d) => {
        const v = atual(d);
        return (
          v && <PontoStatus tom={SITUACAO_VERSAO[v.situacao].tom}>{SITUACAO_VERSAO[v.situacao].label}</PontoStatus>
        );
      },
    },
    { key: "cliente", header: "Cliente vê", cell: clienteVe },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filtrar documentos" className="flex flex-wrap gap-1">
          {RECORTES_DOCUMENTOS.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={recorte === r.value}
              onClick={() => setRecorte(r.value)}
              className={cn(
                "min-h-9 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                recorte === r.value && "bg-muted font-medium text-ink"
              )}
            >
              {r.label} <span className="tabular-nums">{todos.filter(r.vale).length}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setPerguntando(true)}>
            Perguntar ao projeto
          </Button>
          {canEdit && (
            <Button variant="brand" size="sm" onClick={() => setFormulario({ modo: "criar" })}>
              <Plus className="h-4 w-4" aria-hidden />
              Novo documento
            </Button>
          )}
        </div>
      </div>
      <Card className="overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <DataTable
          columns={colunas}
          data={{
            rows: todos.filter((d) => RECORTES_DOCUMENTOS.find((r) => r.value === recorte)?.vale(d)),
            isPending: false,
            error: consulta.error,
          }}
          rowKey={(d) => d.id}
          rowLabel={(d) => `Abrir ${d.codigo}, ${d.titulo}`}
          onRowClick={(d) => setAbertoId(d.id)}
          emptyMessage="Nenhum documento neste recorte."
        />
      </Card>
      {aberto && (
        <DocumentoPainel
          key={aberto.id}
          projetoId={projetoId}
          documento={aberto}
          nomeDisciplina={nomeDisciplina(aberto)}
          canEdit={canEdit}
          coordena={coordena}
          onEditar={() => setFormulario({ modo: "editar", id: aberto.id })}
          onNovaVersao={() => setFormulario({ modo: "versao", id: aberto.id })}
          onComparar={() => {
            setAbertoId(null);
            setComparandoId(aberto.id);
          }}
          onFechar={() => setAbertoId(null)}
        />
      )}
      {dialogo}
      {pergunta}
    </div>
  );
}
