import { AreaDeSoltar } from "@/components/arquivo/AreaDeSoltar";
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileUp, Landmark } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { FilterSelect } from "@/components/filters/FilterBar";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate, formatDateTimeCurto } from "@/lib/format";
import type { StatusTone } from "@/lib/status";
import { ConciliarDialog } from "../components/conciliacao/ConciliarDialog";
import { LoteDialog } from "../components/conciliacao/LoteDialog";
import { SemParDialog } from "../components/conciliacao/SemParDialog";
import {
  useDesfazerConciliacao,
  useFilaConciliacao,
  useImportarExtrato,
  type ResultadoImportacao,
} from "../hooks/useConciliacao";
import { useContasBancarias } from "@/hooks/useContasOpcoes";
import { useLancamentosFiltersData } from "../hooks/useLancamentosFiltersData";
import { contar, motivoDoPar, type LinhaConciliacao, type Situacao } from "../lib/conciliacao";

const ACEITA = ".ofx,.csv,.xlsx,.xls,.pdf";

const ESTADOS: Record<Situacao, { rotulo: string; tom: StatusTone }> = {
  pronta: { rotulo: "Par pronto", tom: "info" },
  escolher: { rotulo: "Escolher", tom: "warning" },
  sem_par: { rotulo: "Sem par", tom: "neutral" },
  conciliada: { rotulo: "Conciliada", tom: "positive" },
  ignorada: { rotulo: "De fora", tom: "neutral" },
};

type Recorte = "preparadas" | "sem_par" | "resolvidas";
const NO_RECORTE: Record<Recorte, Situacao[]> = {
  preparadas: ["pronta", "escolher"],
  sem_par: ["sem_par"],
  resolvidas: ["conciliada", "ignorada"],
};
const VAZIO: Record<Recorte, string> = {
  preparadas: "Nenhum par esperando você.",
  sem_par: "Toda movimentação tem par.",
  resolvidas: "Nada conciliado nos últimos 120 dias.",
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O que o arquivo trouxe, em uma frase. */
function fraseDaImportacao(r: ResultadoImportacao): string {
  if (r.jaImportadoEm) {
    return `${r.arquivo} já tinha entrado em ${formatDateTimeCurto(r.jaImportadoEm)}. Nada foi repetido.`;
  }
  const novas = plural(r.novas, "movimentação nova", "movimentações novas");
  if (r.repetidas === 0) return `${r.arquivo}: ${novas}.`;
  return `${r.arquivo}: ${novas}. ${plural(r.repetidas, "já estava aqui", "já estavam aqui")}.`;
}

/** O que a movimentação encontrou, ou o que foi feito dela. */
function Corresponde({ linha }: { linha: LinhaConciliacao }) {
  if (linha.situacao === "ignorada") return <Duas principal="Fora da conciliação" detalhe={linha.motivo} />;
  if (linha.alvo) {
    const quem =
      linha.decidido_por && linha.decidido_em && `${linha.decidido_por}, ${formatDate(linha.decidido_em.slice(0, 10))}`;
    return (
      <Duas
        principal={linha.alvo.descricao}
        detalhe={[
          linha.alvo.excluido ? "lançamento excluído depois" : linha.alvo.projeto,
          linha.criou_alvo && "criado a partir do extrato",
          quem,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
    );
  }
  if (linha.par) return <Duas principal={linha.par.descricao} detalhe={motivoDoPar(linha.par, linha.data)} />;
  if (linha.estado === "escolher") {
    return linha.candidatos.length === 1 ? (
      <Duas principal={linha.candidatos[0].descricao} detalhe="Outra movimentação aponta para o mesmo lançamento" />
    ) : (
      <Duas
        principal={`${linha.candidatos.length} lançamentos de mesmo valor`}
        detalhe="Valores iguais pedem a sua escolha"
      />
    );
  }
  return <span className="text-sm text-muted-foreground">Nenhum lançamento com este valor e data perto</span>;
}

function Duas({ principal, detalhe }: { principal: string; detalhe?: string | null }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate text-sm text-foreground">{principal}</span>
      {detalhe && <span className="mt-0.5 block text-xs text-muted-foreground">{detalhe}</span>}
    </span>
  );
}

/** Aba Conciliação (SPEC 178): o extrato do banco encontra os lançamentos que já existem. */
export default function Conciliacao({ onIrParaCarteira }: { onIrParaCarteira: () => void }) {
  const dinheiro = useMoneyMask();
  const [params, setParams] = useSearchParams();
  const buscaContas = useContasBancarias();
  const contas = buscaContas.data ?? [];
  const contaId = contas.find((c) => c.id === params.get("conta"))?.id ?? contas[0]?.id ?? null;

  const fila = useFilaConciliacao(contaId);
  const importar = useImportarExtrato(contaId);
  const desfazer = useDesfazerConciliacao();
  const { categorias, projetos } = useLancamentosFiltersData();
  const arquivo = useRef<HTMLInputElement>(null);

  const [recorte, setRecorte] = useState<Recorte>("preparadas");
  const [aberta, setAberta] = useState<LinhaConciliacao | null>(null);
  const [semSugestao, setSemSugestao] = useState(false);
  const [lote, setLote] = useState(false);
  const [aDesfazer, setADesfazer] = useState<LinhaConciliacao | null>(null);

  const linhas = useMemo(() => fila.data ?? [], [fila.data]);
  const n = contar(linhas);
  const visiveis = linhas.filter((l) => NO_RECORTE[recorte].includes(l.estado));

  const procurando = semSugestao || aberta?.estado === "sem_par";
  const fechar = () => {
    setAberta(null);
    setSemSugestao(false);
  };

  const trocarConta = (id: string) => {
    importar.reset();
    setParams(
      (atual) => {
        const novo = new URLSearchParams(atual);
        novo.set("conta", id);
        return novo;
      },
      { replace: true }
    );
  };

  const colunas: ColumnDef<LinhaConciliacao>[] = [
    {
      key: "movimentacao",
      header: "Movimentação no extrato",
      getSortValue: (l) => l.data,
      cell: (l) => <Duas principal={l.descricao} detalhe={formatDate(l.data)} />,
      mobile: "title",
      className: "w-[30%]",
    },
    {
      key: "par",
      header: "Corresponde a",
      cell: (l) => <Corresponde linha={l} />,
      mobile: "subtitle",
      className: "w-[36%]",
    },
    {
      key: "situacao",
      header: "Situação",
      cell: (l) => <PontoStatus tom={ESTADOS[l.estado].tom}>{ESTADOS[l.estado].rotulo}</PontoStatus>,
      mobile: "badge",
      className: "w-[120px]",
    },
    {
      key: "valor",
      header: "Valor",
      align: "end",
      getSortValue: (l) => l.valor,
      cell: (l) => <span className="tabular-nums">{dinheiro(l.valor)}</span>,
      mobile: "trailing",
      className: "w-[130px]",
    },
    {
      key: "acao",
      header: "",
      align: "end",
      cell: (l) =>
        l.situacao === "aberta" ? (
          <Button variant="outline" size="sm" onClick={() => setAberta(l)}>
            {l.estado === "pronta" ? "Conferir" : l.estado === "escolher" ? "Escolher" : "Resolver"}
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setADesfazer(l)}>
            Desfazer
          </Button>
        ),
      className: "w-[120px]",
    },
  ];

  if (buscaContas.data?.length === 0) {
    return (
      <EmptyState
        icon={Landmark}
        title="Cadastre a conta do banco primeiro"
        description="A conciliação compara o extrato com os lançamentos de uma conta. Cadastre a conta na Carteira e volte para importar."
        action={{ label: "Ir para a Carteira", onClick: onIrParaCarteira }}
      />
    );
  }

  const botaoImportar = (
    <Button
      variant="outline"
      size="sm"
      loading={importar.isPending}
      disabled={!contaId}
      onClick={() => arquivo.current?.click()}
    >
      <FileUp className="h-4 w-4" />
      Importar extrato
    </Button>
  );

  const enviarExtrato = (f: File) => importar.mutate(f, { onSuccess: () => setRecorte("preparadas") });

  return (
    <AreaDeSoltar
      accept={ACEITA}
      disabled={!contaId || importar.isPending}
      aviso="Solte o extrato para importar"
      onArquivos={([f]) => enviarExtrato(f)}
      className="space-y-4"
    >
      <input
        ref={arquivo}
        type="file"
        accept={ACEITA}
        className="hidden"
        aria-label="Arquivo do extrato"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) enviarExtrato(f);
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        {contas.length > 1 && contaId && (
          <FilterSelect
            label="Conta"
            value={contaId}
            onChange={trocarConta}
            options={contas.map((c) => ({ value: c.id, label: c.nome }))}
            showValue
          />
        )}
        <EscolhaChips
          ariaLabel="Movimentações"
          value={recorte}
          onChange={(v) => setRecorte(v as Recorte)}
          opcoes={[
            { value: "preparadas", label: `Preparadas ${n.pronta + n.escolher}` },
            { value: "sem_par", label: `Sem par ${n.sem_par}` },
            { value: "resolvidas", label: "Conciliadas" },
          ]}
        />
        <div className="ml-auto flex items-center gap-2 max-md:ml-0">
          {botaoImportar}
          {n.pronta > 0 && (
            <Button variant="brand" size="sm" onClick={() => setLote(true)}>
              Revisar {n.pronta} em lote
            </Button>
          )}
        </div>
      </div>

      {importar.data && (
        <p role="status" className="rounded-xl bg-muted/50 px-4 py-3 text-sm text-ink-soft">
          {fraseDaImportacao(importar.data)}
        </p>
      )}

      {!fila.isPending && !fila.isError && linhas.length === 0 ? (
        <EmptyState
          icon={FileUp}
          title="Nenhum extrato nesta conta"
          description="Baixe o extrato no site do banco (OFX, CSV, planilha ou PDF) e importe aqui. A Pilar procura o lançamento de cada movimentação e você confirma."
          action={{ label: "Importar extrato", onClick: () => arquivo.current?.click() }}
        />
      ) : (
        <DataTable
          columns={colunas}
          data={{
            rows: visiveis,
            isPending: buscaContas.isPending || (fila.isPending && !!contaId),
            error: buscaContas.error ?? fila.error,
          }}
          rowKey={(l) => l.id}
          // No celular o cartão não tem a coluna de ação: o toque nele é a ação.
          onRowClick={(l) => (l.situacao === "aberta" ? setAberta(l) : setADesfazer(l))}
          ignoreInteractiveRowClicks
          emptyMessage={VAZIO[recorte]}
          errorTitle="Não foi possível carregar o extrato"
          loadingLabel="Buscando as movimentações do extrato"
          minWidth="860px"
          larguraFixa
        />
      )}

      {aberta && !procurando && (
        <ConciliarDialog linha={aberta} onNenhum={() => setSemSugestao(true)} onFechar={fechar} />
      )}
      {aberta && procurando && (
        <SemParDialog linha={aberta} categorias={categorias} projetos={projetos} onFechar={fechar} />
      )}
      {lote && <LoteDialog linhas={linhas.filter((l) => l.estado === "pronta")} onFechar={() => setLote(false)} />}
      <ConfirmDialog
        open={!!aDesfazer}
        onOpenChange={(v) => !v && setADesfazer(null)}
        title="Desfazer"
        itemName={aDesfazer?.descricao}
        description={
          aDesfazer?.criou_alvo
            ? "A movimentação volta para a fila e o lançamento criado a partir dela é excluído."
            : "A movimentação volta para a fila e o lançamento volta a ficar como estava antes."
        }
        confirmText="Desfazer"
        variant="default"
        keepOpen
        loading={desfazer.isPending}
        onConfirm={() => aDesfazer && desfazer.mutate(aDesfazer.id, { onSuccess: () => setADesfazer(null) })}
      />
    </AreaDeSoltar>
  );
}
