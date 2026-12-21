import { useMemo, useState } from "react";
import { Mail, ShieldOff } from "lucide-react";
import { PilarPage } from "@/components/PilarPage";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge } from "@/components/StatusBadge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePageTitle } from "@/hooks/usePageTitle";
import { formatDateTime } from "@/lib/format";
import { toDataSourceResult } from "@/types/dataSource";
import { useEmpresas } from "./hooks";
import { indicadores, rotuloTipo, SITUACOES, type Envio, type FiltroSituacao } from "./emailsLib";
import { useEnviosDeEmail, useSupressoesDeEmail } from "./useEmails";
import { FiltroChips } from "./components/FiltroChips";

type Linha = Envio & { empresaNome: string | null };
type Supressao = { email: string; motivo: string; detalhe: string | null; created_at: string };

const MOTIVOS: Record<string, string> = {
  bounce: "Endereço devolveu",
  reclamacao: "Marcou como spam",
  manual: "Bloqueio manual",
};

export default function Emails() {
  usePageTitle("E-mails · Ultra admin");
  const [aba, setAba] = useState<"historico" | "bloqueados">("historico");
  const [dias, setDias] = useState("30");
  const [situacao, setSituacao] = useState<FiltroSituacao>("todos");
  const [tipo, setTipo] = useState("todos");
  const [empresa, setEmpresa] = useState("todos");
  const [busca, setBusca] = useState("");
  const [abertoId, setAbertoId] = useState<string | null>(null);

  const query = useEnviosDeEmail(Number(dias));
  const supressoes = useSupressoesDeEmail();
  const empresasQ = useEmpresas();

  const linhas = useMemo<Linha[]>(() => {
    const nomes = new Map((empresasQ.data ?? []).map((e) => [e.id, e.nome]));
    return (query.data?.envios ?? []).map((e) => ({
      ...e,
      empresaNome: e.empresa_id ? (nomes.get(e.empresa_id) ?? null) : null,
    }));
  }, [query.data, empresasQ.data]);

  // Indicadores seguem período, tipo e empresa; situação e busca só filtram a lista.
  const recorte = linhas.filter(
    (e) => (tipo === "todos" || e.tipo === tipo) && (empresa === "todos" || e.empresa_id === empresa)
  );
  const ind = indicadores(recorte);
  const q = busca.trim().toLowerCase();
  const visiveis = recorte.filter(
    (e) =>
      (situacao === "todos" || SITUACOES[situacao].includes(e.status)) &&
      (!q || [e.destinatario, e.assunto, e.empresaNome ?? ""].some((t) => t.toLowerCase().includes(q)))
  );
  const aberto = linhas.find((e) => e.id === abertoId) ?? null;

  const tipos = [...new Set(linhas.map((e) => e.tipo))].sort();
  const empresas = [...new Map(linhas.flatMap((e) => (e.empresa_id ? [[e.empresa_id, e.empresaNome]] : [])))];

  const colunas: ColumnDef<Linha>[] = [
    {
      key: "assunto",
      header: "Assunto",
      mobile: "title",
      cell: (e) => (
        <div className="min-w-0 max-w-md">
          <p className="truncate font-medium text-ink">{e.assunto}</p>
          <p className="truncate text-xs text-ink-muted">{rotuloTipo(e.tipo)}</p>
        </div>
      ),
    },
    {
      key: "destinatario",
      header: "Para",
      mobile: "subtitle",
      getSortValue: (e) => e.destinatario,
      cell: (e) => (
        <div className="min-w-0">
          <p className="truncate text-ink-soft">{e.destinatario}</p>
          {e.empresaNome && <p className="truncate text-xs text-ink-muted">{e.empresaNome}</p>}
        </div>
      ),
    },
    {
      key: "quando",
      header: "Enviado em",
      mobile: "trailing",
      getSortValue: (e) => e.created_at,
      cell: (e) => <span className="whitespace-nowrap text-ink-soft">{formatDateTime(e.created_at)}</span>,
    },
    {
      key: "situacao",
      header: "Situação",
      mobile: "badge",
      getSortValue: (e) => e.status,
      cell: (e) => <StatusBadge domain="emailEnvio" status={e.status} />,
    },
  ];

  const colunasBloqueados: ColumnDef<Supressao>[] = [
    { key: "email", header: "Endereço", mobile: "title", cell: (s) => <span className="text-ink">{s.email}</span> },
    {
      key: "motivo",
      header: "Motivo",
      mobile: "subtitle",
      cell: (s) => <span className="text-ink-soft">{MOTIVOS[s.motivo] ?? s.motivo}</span>,
    },
    {
      key: "desde",
      header: "Desde",
      mobile: "trailing",
      cell: (s) => <span className="whitespace-nowrap text-ink-soft">{formatDateTime(s.created_at)}</span>,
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

  const cartoes = [
    { rotulo: "Enviados", valor: String(ind.enviados) },
    {
      rotulo: "Taxa de entrega",
      valor: ind.taxaEntrega === null ? "-" : `${ind.taxaEntrega.toLocaleString("pt-BR")}%`,
      nota: `de ${ind.comResposta} com resposta`,
    },
    { rotulo: "Devolvidos", valor: String(ind.devolvidos) },
    { rotulo: "Spam", valor: String(ind.reclamacoes) },
    { rotulo: "Falhas", valor: String(ind.falhas) },
  ];

  return (
    <PilarPage
      title="E-mails"
      search={aba === "historico" ? { value: busca, onChange: setBusca, placeholder: "Buscar e-mail" } : undefined}
    >
      <FiltroChips
        ariaLabel="Ver"
        value={aba}
        onChange={setAba}
        opcoes={[
          { value: "historico", label: "Histórico" },
          { value: "bloqueados", label: "Endereços bloqueados", count: supressoes.data?.length },
        ]}
      />

      {aba === "bloqueados" ? (
        <DataTable
          columns={colunasBloqueados}
          data={toDataSourceResult<Supressao>({
            data: supressoes.data ?? [],
            isLoading: supressoes.isLoading,
            error: supressoes.error,
          })}
          rowKey={(s) => s.email}
          errorTitle="Não foi possível carregar os bloqueios"
          emptyState={
            <EmptyState
              icon={ShieldOff}
              title="Nenhum endereço bloqueado"
              description="Endereço que devolve o e-mail ou marca como spam para de receber e aparece aqui."
            />
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 md:grid-cols-5">
            {cartoes.map((c) => (
              <div key={c.rotulo} className="rounded-xl border border-black/10 bg-background px-3 py-2 md:px-4 md:py-3">
                <p className="text-xs text-ink-muted">{c.rotulo}</p>
                <p className="text-lg font-semibold md:text-xl tabular-nums text-ink">{c.valor}</p>
                {c.nota && <p className="text-xs text-ink-muted">{c.nota}</p>}
              </div>
            ))}
          </div>
          {query.data?.cortado && (
            <p className="text-xs text-warning-strong">
              O período tem mais de 5.000 envios: números e lista consideram só os mais recentes.
            </p>
          )}

          <FiltroChips<FiltroSituacao>
            ariaLabel="Filtrar por situação"
            value={situacao}
            onChange={setSituacao}
            opcoes={[
              { value: "todos", label: "Todos", count: recorte.length },
              ...(
                [
                  ["entregues", "Entregues"],
                  ["aguardando", "Sem confirmação"],
                  ["problema", "Com problema"],
                  ["nao_enviados", "Não enviados"],
                ] as const
              ).map(([value, label]) => ({
                value,
                label,
                count: recorte.filter((e) => SITUACOES[value].includes(e.status)).length,
              })),
            ]}
          />
          <div className="flex flex-wrap gap-2 max-md:grid max-md:grid-cols-2">
            {filtro("Período", dias, setDias, [
              { value: "1", label: "Últimas 24 horas" },
              { value: "7", label: "Últimos 7 dias" },
              { value: "30", label: "Últimos 30 dias" },
              { value: "90", label: "Últimos 90 dias" },
            ])}
            {filtro("Tipo", tipo, setTipo, [
              { value: "todos", label: "Todos os tipos" },
              ...tipos.map((t) => ({ value: t, label: rotuloTipo(t) })),
            ])}
            {filtro("Empresa", empresa, setEmpresa, [
              { value: "todos", label: "Todas as empresas" },
              ...empresas.map(([id, nome]) => ({ value: id, label: nome ?? "Sem nome" })),
            ])}
          </div>

          <DataTable
            columns={colunas}
            data={toDataSourceResult<Linha>({ data: visiveis, isLoading: query.isLoading, error: query.error })}
            rowKey={(e) => e.id}
            onRowClick={(e) => setAbertoId(e.id)}
            defaultSortKey="quando"
            defaultSortDir="desc"
            minWidth="720px"
            errorTitle="Não foi possível carregar os e-mails"
            emptyState={
              <EmptyState
                icon={Mail}
                title="Nenhum e-mail com esses filtros"
                description="Todo e-mail enviado pela plataforma aparece aqui com a situação de entrega."
              />
            }
          />
        </>
      )}

      <Sheet open={!!aberto} onOpenChange={(o) => !o && setAbertoId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {aberto && (
            <div className="space-y-4">
              <SheetHeader className="text-left">
                <SheetTitle>{aberto.assunto}</SheetTitle>
              </SheetHeader>
              <StatusBadge domain="emailEnvio" status={aberto.status} />
              <dl className="space-y-3 text-sm">
                {(
                  [
                    ["Para", aberto.destinatario],
                    ["Empresa", aberto.empresaNome],
                    ["Tipo", rotuloTipo(aberto.tipo)],
                    ["Enviado por", aberto.classe === "escritorio" ? "Escritório cliente" : "Plataforma"],
                    ["Criado em", formatDateTime(aberto.created_at)],
                    ["Última atualização", formatDateTime(aberto.updated_at)],
                    ["Erro", aberto.erro],
                    ["Referência", aberto.referencia_tipo && `${aberto.referencia_tipo} ${aberto.referencia_id ?? ""}`],
                    ["ID no Resend", aberto.resend_id],
                  ] as const
                ).map(([rotulo, valor]) =>
                  valor ? (
                    <div key={rotulo}>
                      <dt className="text-xs text-ink-muted">{rotulo}</dt>
                      <dd className="wrap-break-word text-ink">{valor}</dd>
                    </div>
                  ) : null
                )}
              </dl>
              <p className="text-xs text-ink-muted">O corpo do e-mail não é guardado.</p>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </PilarPage>
  );
}
