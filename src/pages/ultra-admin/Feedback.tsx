import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Image as ImageIcon, MessageSquare } from "lucide-react";
import { PilarPage } from "@/components/PilarPage";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge } from "@/components/StatusBadge";
import { ViewSwitcher } from "@/components/ViewSwitcher";
import { FilterBar, FilterSelect } from "@/components/filters/FilterBar";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useReaberturasChamados } from "@/hooks/useChamados";
import { usePageTitle } from "@/hooks/usePageTitle";
import { statusLabel } from "@/lib/status";
import { toDataSourceResult } from "@/types/dataSource";
import {
  useEmpresas,
  useFeedback,
  useMudarStatusFeedback,
  useUsuariosPlataforma,
  type FeedbackItem,
  type FeedbackStatus,
} from "./hooks";
import { quandoRelativo } from "./lib";
import { FiltroChips } from "./components/FiltroChips";
import { bugVencido, diasAtePrazoDoBug, PRAZO_BUG_DIAS } from "./feedbackPrazo";
import { ATENDIMENTOS, CATEGORIAS, PRIORIDADES, iconeDaCategoria, rotuloDe } from "@/lib/chamado";
import { DetalheChamado } from "./components/DetalheChamado";
import { IndicadoresChamados } from "./components/IndicadoresChamados";

const STATUS: FeedbackStatus[] = ["novo", "em_analise", "planejado", "resolvido", "descartado"];
const ABERTOS: FeedbackStatus[] = ["novo", "em_analise", "planejado"];

type FiltroAtendimento = "abertos" | "todos" | (typeof ATENDIMENTOS)[number];

const FECHADOS = ["resolvido", "encerrado"];
const DIA_MS = 86_400_000;
// Teto de linhas por consulta da API: acima disto os indicadores ficariam parciais.
const LIMITE_CONSULTA = 1000;

type Linha = FeedbackItem & { autor: string | null; empresaNome: string | null };

export default function Feedback() {
  usePageTitle("Atendimentos · Ultra admin");
  const query = useFeedback();
  const usuariosQ = useUsuariosPlataforma();
  const empresasQ = useEmpresas();
  const mudarStatus = useMudarStatusFeedback();
  const [atendimento, setAtendimento] = useState<FiltroAtendimento>("abertos");
  const [dev, setDev] = useState("todos");
  const [categoria, setCategoria] = useState("todos");
  const [empresa, setEmpresa] = useState("todos");
  const [prioridade, setPrioridade] = useState("todos");
  const [periodo, setPeriodo] = useState("todos");
  const [busca, setBusca] = useState("");
  const [indPeriodo, setIndPeriodo] = useState("90");
  const [indEmpresa, setIndEmpresa] = useState("todos");
  const [indCategoria, setIndCategoria] = useState("todos");
  // O chamado aberto mora na URL: é o que o aviso do sino manda.
  const [params, setParams] = useSearchParams();
  const abertoId = params.get("chamado");
  const indicadores = params.get("visao") === "indicadores";
  const mudarVisao = (v: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === "indicadores") n.set("visao", v);
        else n.delete("visao");
        return n;
      },
      { replace: true }
    );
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

  // Hora da última busca: prazo dos bugs calculado sem relógio na render (SPEC 160).
  const agora = query.dataUpdatedAt;

  const linhas = useMemo<Linha[]>(() => {
    const autores = new Map((usuariosQ.data ?? []).map((u) => [u.id, u.nome ?? u.email]));
    const empresas = new Map((empresasQ.data ?? []).map((e) => [e.id, e.nome]));
    return (query.data ?? []).map((f) => ({
      ...f,
      autor: autores.get(f.createdBy) ?? null,
      empresaNome: f.empresaId ? (empresas.get(f.empresaId) ?? null) : null,
    }));
  }, [query.data, usuariosQ.data, empresasQ.data]);

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return linhas.filter((f) => {
      if (atendimento === "abertos") {
        if (FECHADOS.includes(f.atendimento)) return false;
      } else if (atendimento !== "todos" && f.atendimento !== atendimento) return false;
      if (dev === "vencidos") {
        if (!bugVencido(f, agora)) return false;
      } else if (dev === "abertos" ? !ABERTOS.includes(f.status) : dev !== "todos" && f.status !== dev) return false;
      if (categoria !== "todos" && f.categoria !== categoria) return false;
      if (empresa !== "todos" && f.empresaId !== empresa) return false;
      if (prioridade !== "todos" && f.prioridade !== prioridade) return false;
      if (periodo !== "todos" && agora - Date.parse(f.createdAt) > Number(periodo) * DIA_MS) return false;
      if (!q) return true;
      return [f.protocolo, f.titulo ?? "", f.descricao, f.autor ?? "", f.empresaNome ?? ""].some((t) =>
        t.toLowerCase().includes(q)
      );
    });
  }, [linhas, atendimento, dev, categoria, empresa, prioridade, periodo, busca, agora]);

  const aberto = linhas.find((f) => f.id === abertoId) ?? null;
  const responsaveis = (usuariosQ.data ?? [])
    .filter((u) => u.role === "ultra_admin")
    .map((u) => ({ id: u.id, nome: u.nome ?? u.email ?? "Equipe Pilar" }));
  const nomeResponsavel = (id: string | null) => responsaveis.find((r) => r.id === id)?.nome ?? null;
  const empresasComChamado = [...new Map(linhas.flatMap((f) => (f.empresaId ? [[f.empresaId, f.empresaNome]] : [])))];

  const reaberturasQ = useReaberturasChamados(indicadores);
  // Falha ao ler as reaberturas vira "sem dado", nunca zero.
  const reaberturas = useMemo(
    () => (reaberturasQ.isError ? null : (reaberturasQ.data ?? []).map((r) => ({ chamadoId: r.chamado_id }))),
    [reaberturasQ.data, reaberturasQ.isError]
  );

  const doRecorte = useMemo(
    () =>
      linhas.filter(
        (f) =>
          (indEmpresa === "todos" || f.empresaId === indEmpresa) &&
          (indCategoria === "todos" || f.categoria === indCategoria)
      ),
    [linhas, indEmpresa, indCategoria]
  );
  const opcoesEmpresa = [
    { value: "todos", label: "Todas as empresas" },
    ...empresasComChamado.map(([id, nome]) => ({ value: id, label: nome ?? "Sem nome" })),
  ];

  const colunas: ColumnDef<Linha>[] = [
    {
      key: "chamado",
      header: "Chamado",
      mobile: "title",
      cell: (f) => {
        const Icone = iconeDaCategoria(f.categoria);
        return (
          <div className="flex min-w-0 max-w-md gap-2.5">
            <Icone
              size={15}
              strokeWidth={1.5}
              className="mt-0.5 shrink-0 text-ink-soft"
              aria-label={rotuloDe(CATEGORIAS, f.categoria)}
            />
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">{f.titulo ?? "Problema relatado"}</p>
              <p className="truncate text-xs text-ink-muted">
                <span className="tabular-nums">{f.protocolo}</span>
                {f.prioridade !== "normal" && (
                  <span className="font-medium text-warning-strong"> · {rotuloDe(PRIORIDADES, f.prioridade)}</span>
                )}{" "}
                · {rotuloDe(CATEGORIAS, f.categoria)}
              </p>
            </div>
            {f.printPath && <ImageIcon size={14} className="mt-0.5 shrink-0 text-ink-muted" aria-label="Tem print" />}
          </div>
        );
      },
    },
    {
      key: "autor",
      header: "De",
      mobile: "subtitle",
      getSortValue: (f) => f.empresaNome ?? "",
      cell: (f) => (
        <div className="min-w-0">
          <p className="truncate text-ink-soft">{f.autor ?? "-"}</p>
          {f.empresaNome && <p className="truncate text-xs text-ink-muted">{f.empresaNome}</p>}
        </div>
      ),
    },
    {
      key: "interacao",
      header: "Última interação",
      mobile: "trailing",
      getSortValue: (f) => f.ultimaInteracaoEm,
      cell: (f) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-ink-soft">
          {f.atendimento === "aguardando_pilar" && (
            <span role="img" aria-label="Cliente respondeu" className="size-2 rounded-full bg-brand" />
          )}
          {quandoRelativo(f.ultimaInteracaoEm)}
        </span>
      ),
    },
    {
      key: "responsavel",
      header: "Responsável",
      getSortValue: (f) => nomeResponsavel(f.responsavelId) ?? "",
      cell: (f) => <span className="text-ink-soft">{nomeResponsavel(f.responsavelId) ?? "-"}</span>,
    },
    {
      key: "atendimento",
      header: "Atendimento",
      mobile: "badge",
      getSortValue: (f) => ATENDIMENTOS.indexOf(f.atendimento as (typeof ATENDIMENTOS)[number]),
      cell: (f) => <StatusBadge domain="atendimento" status={f.atendimento} />,
    },
    {
      key: "dev",
      header: "Desenvolvimento",
      getSortValue: (f) => STATUS.indexOf(f.status),
      cell: (f) => {
        const dias = diasAtePrazoDoBug(f, agora);
        return (
          <div className="flex flex-col items-start gap-0.5">
            <StatusBadge domain="feedback" status={f.status} />
            {dias !== null && dias <= 2 && (
              <span className="text-xs font-medium text-danger-strong">
                {dias < 0 ? `Atrasado ${-dias} d` : `Vence em ${dias} d`}
              </span>
            )}
          </div>
        );
      },
    },
  ];

  const filtro = (
    rotulo: string,
    valor: string,
    mudar: (v: string) => void,
    opcoes: { value: string; label: string }[]
  ) => (
    <Select value={valor} onValueChange={mudar}>
      <SelectTrigger aria-label={rotulo} className="h-9 w-auto gap-2 text-xs max-md:w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opcoes.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <PilarPage
      title="Atendimentos"
      search={indicadores ? undefined : { value: busca, onChange: setBusca, placeholder: "Buscar chamado" }}
      toolbar={
        <FilterBar>
          <ViewSwitcher
            options={[
              { value: "chamados", label: "Chamados" },
              { value: "indicadores", label: "Indicadores" },
            ]}
            value={indicadores ? "indicadores" : "chamados"}
            onChange={mudarVisao}
          />
          {indicadores && (
            <>
              <FilterSelect
                label="Período"
                showValue
                value={indPeriodo}
                onChange={setIndPeriodo}
                options={[
                  { value: "7", label: "Últimos 7 dias" },
                  { value: "30", label: "Últimos 30 dias" },
                  { value: "90", label: "Últimos 90 dias" },
                  { value: "365", label: "Últimos 12 meses" },
                  { value: "todos", label: "Todo o período" },
                ]}
              />
              <FilterSelect
                label="Empresa"
                emptyValue="todos"
                value={indEmpresa}
                onChange={setIndEmpresa}
                options={opcoesEmpresa}
              />
              <FilterSelect
                label="Categoria"
                emptyValue="todos"
                value={indCategoria}
                onChange={setIndCategoria}
                options={[{ value: "todos", label: "Todas as categorias" }, ...CATEGORIAS]}
              />
            </>
          )}
        </FilterBar>
      }
    >
      {linhas.length >= LIMITE_CONSULTA && (
        <p className="text-xs font-medium text-warning-strong">
          Mostrando só os {LIMITE_CONSULTA} chamados mais recentes. Contagens e indicadores estão parciais.
        </p>
      )}
      {indicadores ? (
        <IndicadoresChamados
          lista={doRecorte}
          periodoDias={indPeriodo === "todos" ? null : Number(indPeriodo)}
          agora={agora}
          reaberturas={reaberturas}
          carregando={query.isLoading || reaberturasQ.isLoading}
          erro={!!query.error}
        />
      ) : (
        <>
          <FiltroChips<FiltroAtendimento>
            ariaLabel="Filtrar por atendimento"
            value={atendimento}
            onChange={setAtendimento}
            opcoes={[
              {
                value: "abertos",
                label: "Em aberto",
                count: linhas.filter((f) => !FECHADOS.includes(f.atendimento)).length,
              },
              ...ATENDIMENTOS.map((s) => ({
                value: s,
                label: statusLabel("atendimento", s),
                count: linhas.filter((f) => f.atendimento === s).length,
              })),
              { value: "todos", label: "Todos", count: linhas.length },
            ]}
          />
          <div className="flex flex-wrap gap-2 max-md:grid max-md:grid-cols-2">
            {filtro("Categoria", categoria, setCategoria, [
              { value: "todos", label: "Todas as categorias" },
              ...CATEGORIAS,
            ])}
            {filtro("Empresa", empresa, setEmpresa, opcoesEmpresa)}
            {filtro("Prioridade", prioridade, setPrioridade, [
              { value: "todos", label: "Toda prioridade" },
              ...PRIORIDADES,
            ])}
            {filtro("Desenvolvimento", dev, setDev, [
              { value: "todos", label: "Todo dev" },
              { value: "abertos", label: "Dev em aberto" },
              { value: "vencidos", label: `Bugs com mais de ${PRAZO_BUG_DIAS} dias` },
              ...STATUS.map((s) => ({ value: s, label: statusLabel("feedback", s) })),
            ])}
            {filtro("Período", periodo, setPeriodo, [
              { value: "todos", label: "Todo o período" },
              { value: "7", label: "Últimos 7 dias" },
              { value: "30", label: "Últimos 30 dias" },
              { value: "90", label: "Últimos 90 dias" },
            ])}
          </div>

          <DataTable
            columns={colunas}
            data={toDataSourceResult<Linha>({ data: visiveis, isLoading: query.isLoading, error: query.error })}
            rowKey={(f) => f.id}
            onRowClick={(f) => abrir(f.id)}
            defaultSortKey="interacao"
            defaultSortDir="desc"
            minWidth="860px"
            errorTitle="Não foi possível carregar os chamados"
            emptyState={
              <EmptyState
                icon={MessageSquare}
                title={atendimento === "abertos" ? "Nenhum chamado em aberto" : "Nada com esses filtros"}
                description="Chega aqui, no sino e por e-mail quando alguém usa o botão Feedback no menu do usuário."
              />
            }
          />
        </>
      )}

      <Sheet open={!!aberto} onOpenChange={(o) => !o && abrir(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {aberto && (
            <DetalheChamado
              key={aberto.id}
              item={aberto}
              responsaveis={responsaveis}
              statusDev={STATUS}
              onStatusDev={(s) => mudarStatus.mutate({ id: aberto.id, status: s })}
            />
          )}
        </SheetContent>
      </Sheet>
    </PilarPage>
  );
}
