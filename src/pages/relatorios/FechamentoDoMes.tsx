import { useState } from "react";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { FormDialog } from "@/components/FormDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTime } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import {
  AVISO,
  exportarExcel,
  exportarPdf,
  extratoDaConta,
  mesesRecentes,
  mesPorExtenso,
  ressalvas,
  resultado,
  type ContaNoMes,
  type DadosFechamento,
  type Fechamento,
  type LinhaResultado,
} from "./fechamento";
import { useGerarFechamento, usePreviaFechamento, useVersoesFechamento } from "./useFechamento";

const TOM_EXTRATO = { completo: "positive", parcial: "warning", ausente: "danger" } as const;

const COLUNAS_CONTA: ColumnDef<ContaNoMes>[] = [
  { key: "nome", header: "Conta", mobile: "title", cell: (c) => c.nome },
  {
    key: "extrato",
    header: "Extrato",
    mobile: "badge",
    cell: (c) => <PontoStatus tom={TOM_EXTRATO[c.situacao]}>{extratoDaConta(c)}</PontoStatus>,
  },
  {
    key: "a_conferir",
    header: "A conferir",
    align: "end",
    mobile: "trailing",
    cell: (c) => (c.a_conferir ? <span className="tabular-nums">{c.a_conferir}</span> : "-"),
  },
];

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Fechamento gerencial do mês (SPEC 185): cobertura por conta, resultado, ressalvas e versões. */
export function FechamentoDoMes() {
  const [meses] = useState(() => mesesRecentes(13));
  // O mês que se fecha é o que acabou, não o que está correndo.
  const [mes, setMes] = useState(meses[1]);
  const podeGerar = usePermissions().can("financeiro", "edit");
  const previa = usePreviaFechamento(mes);
  const versoes = useVersoesFechamento(mes);
  const [gerando, setGerando] = useState(false);

  return (
    <section className="space-y-4" aria-label="Fechamento do mês">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-ink">Fechamento do mês</h3>
          <p className="text-sm text-muted-foreground">{AVISO} Nenhum lançamento é alterado.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={mes} onValueChange={setMes}>
            <SelectTrigger className="w-auto min-w-44" aria-label="Mês do fechamento">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {meses.map((m) => (
                <SelectItem key={m} value={m}>
                  {maiuscula(mesPorExtenso(m))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {podeGerar && previa.data && (
            <Button variant="outline" onClick={() => setGerando(true)}>
              Gerar relatório
            </Button>
          )}
        </div>
      </div>

      {previa.isPending ? (
        <Esqueleto forma="painel" />
      ) : previa.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          Não foi possível somar este mês.
          <Button variant="outline" size="sm" onClick={() => void previa.refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <Previa dados={previa.data} />
      )}
      {!!versoes.data?.length && <Versoes versoes={versoes.data} />}
      {gerando && previa.data && <GerarDialog dados={previa.data} onClose={() => setGerando(false)} />}
    </section>
  );
}

function Previa({ dados }: { dados: DadosFechamento }) {
  const moeda = useMoneyMask();
  const notas = ressalvas(dados, moeda);
  const valor = (l: LinhaResultado, v: number) => (
    <span className={cn("tabular-nums", l.total && "font-semibold", v < 0 && "text-danger-mid")}>{moeda(v)}</span>
  );
  const colunas: ColumnDef<LinhaResultado>[] = [
    {
      key: "rotulo",
      header: "Resultado por competência",
      mobile: "title",
      cell: (l) => <span className={cn(l.total && "font-semibold")}>{l.rotulo}</span>,
    },
    { key: "mes", header: "No mês", align: "end", mobile: "trailing", cell: (l) => valor(l, l.mes) },
    { key: "anterior", header: "Mês anterior", align: "end", cell: (l) => valor(l, l.anterior) },
  ];

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <PontoStatus tom={notas.length ? "warning" : "positive"}>
          {notas.length ? `${notas.length} ${notas.length === 1 ? "ressalva" : "ressalvas"}` : "Sem ressalvas"}
        </PontoStatus>
        <ListaRessalvas notas={notas} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <DataTable
            columns={colunas}
            data={{ rows: resultado(dados), isPending: false, error: null }}
            rowKey={(l) => l.rotulo}
            density="compact"
          />
          <dl className="flex flex-wrap gap-x-6 gap-y-1 px-3 text-sm" aria-label="Caixa do mês">
            {(
              [
                ["Entrou no caixa", dados.entrou],
                ["Saiu do caixa", dados.saiu],
                ["Saldo do mês", dados.entrou - dados.saiu],
              ] as const
            ).map(([rotulo, v]) => (
              <div key={rotulo} className="flex gap-1.5">
                <dt className="text-muted-foreground">{rotulo}</dt>
                <dd className="font-medium tabular-nums">{moeda(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <DataTable
          columns={COLUNAS_CONTA}
          data={{ rows: dados.contas, isPending: false, error: null }}
          rowKey={(c) => c.nome}
          emptyMessage="Nenhuma conta bancária cadastrada."
          density="compact"
        />
      </div>
    </div>
  );
}

function ListaRessalvas({ notas }: { notas: string[] }) {
  if (!notas.length) return null;
  return (
    <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
      {notas.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

function Versoes({ versoes }: { versoes: Fechamento[] }) {
  const [exportando, setExportando] = useState<string | null>(null);
  const exportar = async (f: Fechamento, formato: "pdf" | "xlsx") => {
    setExportando(f.id + formato);
    try {
      await (formato === "pdf" ? exportarPdf(f) : exportarExcel(f));
    } catch {
      toast.error("Arquivo não gerado", { description: "Tente de novo em instantes." });
    } finally {
      setExportando(null);
    }
  };

  return (
    <ul className="divide-y rounded-lg border" aria-label="Versões geradas">
      {versoes.map((f) => {
        const notas = ressalvas(f.dados).length;
        return (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0 text-sm">
              <p className="font-medium">{`Versão ${f.versao}`}</p>
              <p className="text-muted-foreground">
                {`Gerada em ${formatDateTime(f.gerado_em)}`}
                {f.gerado_por_nome && ` por ${f.gerado_por_nome}`}
                {notas > 0 && ` · ${notas} ${notas === 1 ? "ressalva" : "ressalvas"}`}
              </p>
              {f.comentario && <p className="mt-1 whitespace-pre-line">{f.comentario}</p>}
            </div>
            <div className="flex gap-2">
              {(["pdf", "xlsx"] as const).map((formato) => (
                <Button
                  key={formato}
                  variant="outline"
                  size="sm"
                  loading={exportando === f.id + formato}
                  disabled={!!exportando}
                  aria-label={`Exportar versão ${f.versao} em ${formato === "pdf" ? "PDF" : "Excel"}`}
                  onClick={() => void exportar(f, formato)}
                >
                  {formato === "pdf" ? (
                    <FileDown className="mr-1.5 h-4 w-4" />
                  ) : (
                    <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                  )}
                  {formato === "pdf" ? "PDF" : "Excel"}
                </Button>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function GerarDialog({ dados, onClose }: { dados: DadosFechamento; onClose: () => void }) {
  const moeda = useMoneyMask();
  const [comentario, setComentario] = useState("");
  const gerar = useGerarFechamento();
  const notas = ressalvas(dados, moeda);

  const enviar = async () => {
    try {
      await gerar.mutateAsync({ mes: dados.mes, comentario });
      toast.success("Relatório gerado", { description: "Exporte em PDF ou Excel na lista de versões." });
      onClose();
    } catch (e) {
      toast.error("Relatório não gerado", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Fechamento de ${mesPorExtenso(dados.mes)}`}
      description="A versão guarda os números de agora. Se algo mudar depois, gere outra."
      submitLabel={notas.length ? "Gerar com ressalvas" : "Gerar relatório"}
      onSubmit={() => void enviar()}
      isPending={gerar.isPending}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Ressalvas que saem no documento</p>
          {notas.length ? <ListaRessalvas notas={notas} /> : <p className="text-sm text-muted-foreground">Nenhuma.</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="comentario-fechamento">Comentário (opcional)</Label>
          <Textarea
            id="comentario-fechamento"
            rows={3}
            maxLength={1000}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
          />
        </div>
      </div>
    </FormDialog>
  );
}
