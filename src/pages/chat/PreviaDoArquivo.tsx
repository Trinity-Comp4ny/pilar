import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewSwitcher } from "@/components/ViewSwitcher";
import { formatNumber } from "@/lib/format";
import { abrirPdf, desenharFolha } from "@/lib/pdfFolha";
import { conteudoDaPlanilha } from "./conteudo";
import type { ArquivoDaMensagem, ConteudoDoArquivo } from "./chatTipos";

const MAX_PAGINAS = 30;
const MAX_LINHAS = 200;
/** Boa de ler na tela sem pesar no celular. */
const LADO_DA_PAGINA = 1600;

const Aviso = ({ children }: { children: ReactNode }) => (
  <p className="px-6 py-10 text-center text-sm text-muted-foreground">{children}</p>
);
const Nota = ({ children }: { children: ReactNode }) => (
  <p className="py-3 text-center text-xs text-muted-foreground">{children}</p>
);
const Carregando = ({ rotulo, className }: { rotulo: string; className: string }) => (
  <div role="status" aria-label={rotulo} className="p-4 md:p-5">
    <Skeleton className={className} />
  </div>
);
const NaoAbriu = () => <Aviso>Não deu para mostrar esse arquivo aqui. O agente ainda pode conseguir ler.</Aviso>;

function PreviaDaImagem({ arquivo, nome }: { arquivo: File; nome: string }) {
  const [url, setUrl] = useState<string>();
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    const nova = URL.createObjectURL(arquivo);
    setUrl(nova);
    return () => URL.revokeObjectURL(nova);
  }, [arquivo]);
  if (falhou) return <NaoAbriu />;
  return (
    <div className="grid place-items-center p-4">
      {url && (
        <img src={url} alt={nome} onError={() => setFalhou(true)} className="max-h-[74dvh] max-w-full object-contain" />
      )}
    </div>
  );
}

/** Uma imagem por página, na ordem. O canvas é solto a cada página: PDF longo não enche a memória do celular. */
function PreviaDoPdf({ arquivo, nome }: { arquivo: File; nome: string }) {
  const [paginas, setPaginas] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vivo = true;
    const urls: string[] = [];
    const desenhar = async () => {
      const pdf = await abrirPdf(arquivo);
      try {
        if (vivo) setTotal(pdf.numPages);
        for (let n = 1; vivo && n <= Math.min(pdf.numPages, MAX_PAGINAS); n++) {
          const canvas = await desenharFolha(pdf, n, undefined, LADO_DA_PAGINA);
          const imagem = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
          canvas.width = 0;
          if (!vivo || !imagem) continue;
          urls.push(URL.createObjectURL(imagem));
          setPaginas([...urls]);
        }
      } finally {
        await pdf.destroy();
      }
    };
    desenhar().catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [arquivo]);

  if (falhou && paginas.length === 0) return <NaoAbriu />;
  if (paginas.length === 0)
    return <Carregando rotulo="Abrindo o PDF" className="mx-auto h-[60dvh] w-full max-w-[760px]" />;
  return (
    <div className="flex flex-col items-center gap-3 bg-muted p-3 md:p-5">
      {paginas.map((url, i) => (
        <img
          key={url}
          src={url}
          alt={`Página ${i + 1} de ${nome}`}
          className="w-full max-w-[760px] rounded-md border border-border"
        />
      ))}
      {total > MAX_PAGINAS && <Nota>{`Mostrando ${MAX_PAGINAS} de ${total} páginas.`}</Nota>}
    </div>
  );
}

type Tabela = Extract<ConteudoDoArquivo, { formato: "tabela" }>;
type Linha = { n: number; celulas: Tabela["linhas"][number] };

const mostrar = (c: string | number | null) => {
  if (typeof c === "number") return formatNumber(c, 2);
  const data = /^(\d{4})-(\d{2})-(\d{2})$/.exec(c ?? "");
  return data ? `${data[3]}/${data[2]}/${data[1]}` : c;
};

function TabelaDaAba({ tabela }: { tabela: Tabela }) {
  const linhas = useMemo(
    () => tabela.linhas.slice(0, MAX_LINHAS).map((celulas, n): Linha => ({ n, celulas })),
    [tabela]
  );
  const colunas = useMemo(
    () =>
      tabela.colunas.map((titulo, i): ColumnDef<Linha> => {
        const numerica = linhas.some((l) => typeof l.celulas[i] === "number");
        return {
          key: String(i),
          header: titulo,
          align: numerica ? "end" : "start",
          // Texto quebra a linha: no celular o valor, que costuma ser a última coluna, continua à vista.
          className: numerica ? "whitespace-nowrap" : "min-w-[96px] max-w-[320px] break-words",
          cell: (l) => mostrar(l.celulas[i] ?? null),
        };
      }),
    [tabela, linhas]
  );
  return (
    <>
      <DataTable
        columns={colunas}
        data={{ rows: linhas }}
        rowKey={(l) => String(l.n)}
        density="compact"
        emptyMessage="A planilha não tem linhas."
      />
      {tabela.total_linhas > linhas.length && (
        <Nota>{`Mostrando ${linhas.length} de ${formatNumber(tabela.total_linhas)} linhas.`}</Nota>
      )}
    </>
  );
}

function PreviaDaPlanilha({ arquivo }: { arquivo: File }) {
  const [partes, setPartes] = useState<ConteudoDoArquivo[]>();
  const [falhou, setFalhou] = useState(false);
  const [aba, setAba] = useState("0");
  useEffect(() => {
    let vivo = true;
    conteudoDaPlanilha(arquivo).then(
      (p) => vivo && setPartes(p),
      () => vivo && setFalhou(true)
    );
    return () => {
      vivo = false;
    };
  }, [arquivo]);

  if (falhou) return <NaoAbriu />;
  if (!partes) return <Carregando rotulo="Abrindo a planilha" className="h-40 w-full" />;
  const tabelas = partes.filter((p): p is Tabela => p.formato === "tabela");
  const texto = partes.find((p) => p.formato === "texto");
  const deFora = partes.find((p) => p.formato === "ausente");
  if (tabelas.length === 0) {
    return texto?.formato === "texto" && texto.texto ? (
      <pre className="whitespace-pre-wrap break-words p-5 text-xs text-ink">{texto.texto.slice(0, 20_000)}</pre>
    ) : (
      <Aviso>A planilha está vazia.</Aviso>
    );
  }
  return (
    <div className="p-4 md:p-5">
      {tabelas.length > 1 && (
        <ViewSwitcher
          options={tabelas.map((t, i) => ({ value: String(i), label: t.aba ?? `Aba ${i + 1}` }))}
          value={aba}
          onChange={setAba}
          ariaLabel="Abas da planilha"
          larguraTotalNoMobile
          className="mb-3"
        />
      )}
      <TabelaDaAba tabela={tabelas[Number(aba)]} />
      {deFora?.formato === "ausente" && deFora.motivo && <Nota>{`Aviso: ${deFora.motivo}.`}</Nota>}
    </div>
  );
}

/** O arquivo mandado no chat, aberto por cima da conversa. Sai da memória da aba: nada é baixado nem guardado. */
export function PreviaDoArquivo({
  dados,
  arquivo,
  onFechar,
}: {
  dados: ArquivoDaMensagem;
  arquivo: File | undefined;
  onFechar: () => void;
}) {
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="flex flex-col gap-0 overflow-hidden p-0">
        <div className="shrink-0 border-b border-border px-6 pb-4 pr-12 md:pt-5">
          <DialogTitle className="truncate text-base">{dados.nome}</DialogTitle>
          <DialogDescription className="text-xs">{dados.detalhe}</DialogDescription>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!arquivo ? (
            <Aviso>O arquivo não fica guardado na conversa. Mande de novo para ver.</Aviso>
          ) : dados.tipo === "imagem" ? (
            <PreviaDaImagem arquivo={arquivo} nome={dados.nome} />
          ) : dados.tipo === "pdf" ? (
            <PreviaDoPdf arquivo={arquivo} nome={dados.nome} />
          ) : (
            <PreviaDaPlanilha arquivo={arquivo} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
