import { usePermissions } from "@/hooks/usePermissions";
import { lazy, Suspense, useRef, useState, type ReactNode } from "react";
import { FileBox, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { StatusBadge } from "@/components/StatusBadge";
import { LeituraDialog } from "./LeituraDialog";
import { useMarcarEtapa, useNomesDosAmbientes, useRenomearAmbiente } from "@/pages/obras/hooks/useNomesDosAmbientes";
import { usePlantaDaObra } from "@/pages/obras/hooks/usePlantaDaObra";
import {
  DISCIPLINAS_PROJETO,
  disciplinaDoArquivo,
  type DisciplinaProjeto,
} from "@/pages/obras/lib/disciplinaDoArquivo";
import { formatDateTime, formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  conteudoRecusado,
  emLeitura,
  recusaDoArquivo,
  dispararLeitura,
  LEITURAS_POR_OBRA,
  useEnviarArquivo,
  useLeiturasDoMes,
  useObraProjetoArquivos,
  useRemoverArquivo,
  type ProjetoArquivo,
} from "@/pages/obras/hooks/useObraProjetoArquivos";

// O desenho só baixa na obra que tem planta lida.
const PlantaViewer = lazy(() => import("./PlantaViewer").then((m) => ({ default: m.PlantaViewer })));

type Props = { obraId: string; empresaId: string; canEdit: boolean };

const tamanho = (bytes: number) => `${formatDecimal(Math.max(bytes / 1024 / 1024, 0.1), 1)} MB`;

const OPCIONAIS: { id: DisciplinaProjeto; nome: string; le: string }[] = [
  { id: "estrutura", nome: "Estrutural", le: "Pilares, vigas, lajes e fundação" },
  { id: "elétrica", nome: "Elétrico", le: "Pontos e trajetos" },
  { id: "hidráulica", nome: "Hidráulico", le: "Pontos e tubulação" },
  { id: "metálica", nome: "Estrutura metálica", le: "Pilares e vigas" },
];

type EnvioProps = {
  nome: string;
  rotulo: string;
  destaque?: boolean;
  ocupado: boolean;
  onEscolher: (lista: FileList | null) => void;
};

/** O campo já diz a disciplina: não se pergunta de novo. */
function Envio({ nome, rotulo, destaque, ocupado, onEscolher }: EnvioProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant={destaque ? "brand" : "outline"}
        size="sm"
        loading={ocupado}
        onClick={() => input.current?.click()}
      >
        <Upload className="mr-1.5 h-4 w-4" />
        {rotulo}
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        accept=".dwg,.ifc"
        aria-label={`Arquivo: ${nome}`}
        className="hidden"
        onChange={(e) => {
          onEscolher(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );
}

type SoltarProps = { ativo: boolean; onSoltar: (lista: FileList) => void; className?: string; children: ReactNode };

function Soltar({ ativo, onSoltar, className, children }: SoltarProps) {
  const [arrastando, setArrastando] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setArrastando(ativo);
      }}
      onDragLeave={() => setArrastando(false)}
      onDrop={(e) => {
        e.preventDefault();
        setArrastando(false);
        if (ativo) onSoltar(e.dataTransfer.files);
      }}
      className={cn(className, arrastando && "bg-brand/5")}
    >
      {children}
    </div>
  );
}

export function ObraProjetoTab({ obraId, empresaId, canEdit }: Props) {
  // empresa de Ultra Admin não tem limite de leitura (migration obra_projeto_cota_ultra)
  const { isUltraAdmin } = usePermissions();
  const { data: arquivos = [], isLoading, isError, refetch } = useObraProjetoArquivos(obraId);
  const { data: leituras } = useLeiturasDoMes(obraId);
  const { data: planta } = usePlantaDaObra(obraId, empresaId, arquivos);
  const { data: nomes = [] } = useNomesDosAmbientes(obraId);
  const renomear = useRenomearAmbiente(obraId);
  const marcar = useMarcarEtapa(obraId);
  const enviar = useEnviarArquivo(obraId, empresaId);
  const remover = useRemoverArquivo(obraId);
  const [enviando, setEnviando] = useState<DisciplinaProjeto | null>(null);
  const [verLeitura, setVerLeitura] = useState(false);
  const [aRemover, setARemover] = useState<ProjetoArquivo | null>(null);

  // Um por vez: arquivo grande em paralelo derruba conexão de canteiro.
  const enviarPara = async (disciplina: DisciplinaProjeto, lista: FileList | null) => {
    const escolhidos = Array.from(lista ?? []);
    if (!escolhidos.length) return;
    setEnviando(disciplina);
    let enviados = 0;
    for (const arquivo of escolhidos) {
      const repetido = arquivos.some((a) => a.nome === arquivo.name && a.tamanho_bytes === arquivo.size);
      const recusa =
        recusaDoArquivo(arquivo) ??
        (repetido
          ? "Este arquivo já foi enviado nesta obra."
          : await conteudoRecusado(arquivo).catch(() => "Não foi possível abrir o arquivo."));
      if (recusa) {
        toast.error(arquivo.name, { description: recusa });
        continue;
      }
      const peloNome = disciplinaDoArquivo(arquivo.name);
      if (peloNome && peloNome !== disciplina) {
        const outra = DISCIPLINAS_PROJETO.find((d) => d.id === peloNome)?.nome;
        toast.warning(arquivo.name, {
          description: `Pelo nome, parece ser de ${outra}. Se for, remova e envie no campo certo.`,
        });
      }
      try {
        await enviar.mutateAsync({ arquivo, disciplina });
        enviados++;
        setVerLeitura(true);
      } catch {
        toast.error("Não foi possível enviar", { description: arquivo.name });
      }
    }
    setEnviando(null);
    // um disparo por lote, não um por arquivo
    if (enviados) void dispararLeitura(obraId);
  };

  const confirmarRemocao = async () => {
    if (!aRemover) return;
    try {
      await remover.mutateAsync(aRemover);
      toast.success("Arquivo removido");
    } catch {
      toast.error("Não foi possível remover", { description: "Tente novamente" });
    }
    setARemover(null);
  };

  if (isLoading) return <Esqueleto forma="cards" linhas={3} label="Carregando os arquivos" />;
  if (isError)
    return (
      <EmptyState
        icon={FileBox}
        title="Não foi possível carregar os arquivos"
        description="Confira a conexão e tente de novo."
        action={{ label: "Tentar de novo", onClick: () => void refetch() }}
      />
    );

  const de = (disciplina: string) => arquivos.filter((a) => (a.disciplina ?? "outros") === disciplina);
  const arquitetonico = de("arquitetura");
  const temBase = arquitetonico.length > 0;
  const outros = de("outros");

  const linhas = (lista: ProjetoArquivo[]) =>
    lista.map((a) => (
      <div key={a.id} className="flex items-center gap-3 py-2">
        <FileBox className="h-5 w-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink">{a.nome}</p>
          <p className="text-xs text-muted-foreground">
            {a.formato.toUpperCase()} · {tamanho(a.tamanho_bytes)} · {formatDateTime(a.created_at)}
          </p>
          {a.detalhe && <p className="text-xs text-muted-foreground">{a.detalhe}</p>}
        </div>
        <StatusBadge domain="projeto_arquivo" status={a.status} />
        {canEdit && (
          <Button variant="ghost" size="icon" aria-label={`Remover ${a.nome}`} onClick={() => setARemover(a)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    ));

  const envio = (id: DisciplinaProjeto, nome: string, rotulo: string, destaque?: boolean) => (
    <Envio
      nome={nome}
      rotulo={rotulo}
      destaque={destaque}
      ocupado={enviando === id}
      onEscolher={(lista) => void enviarPara(id, lista)}
    />
  );

  const temPlanta = !!planta && planta.pavs.length > 0;

  const painel = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {leituras !== undefined && (
          <p className="text-sm text-muted-foreground">
            {isUltraAdmin
              ? `${leituras} ${leituras === 1 ? "leitura" : "leituras"} neste mês, sem limite`
              : `${leituras} de ${LEITURAS_POR_OBRA} leituras usadas neste mês`}
          </p>
        )}
        {arquivos.some(emLeitura) && (
          <Button variant="outline" size="sm" onClick={() => setVerLeitura(true)}>
            Acompanhar a leitura
          </Button>
        )}
      </div>

      <Soltar ativo={canEdit && !enviando} onSoltar={(l) => void enviarPara("arquitetura", l)}>
        {temBase ? (
          <Card className="rounded-2xl">
            <CardContent className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-ink">Projeto arquitetônico</h3>
                {canEdit && envio("arquitetura", "Projeto arquitetônico", "Enviar revisão")}
              </div>
              {linhas(arquitetonico)}
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-brand bg-card px-4 py-8 text-center">
            {canEdit && <Badge variant="secondary">Comece por aqui</Badge>}
            <h3 className="font-semibold text-ink">Projeto arquitetônico</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              Ainda não tem arquivo. É a base: dele saem os ambientes e os pavimentos.
            </p>
            {canEdit && (
              <>
                {envio("arquitetura", "Projeto arquitetônico", "Enviar arquitetônico", true)}
                <p className="text-xs text-muted-foreground">DWG ou IFC, até 200 MB</p>
              </>
            )}
          </div>
        )}
      </Soltar>

      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <h3 className="font-semibold text-ink">
            Outros projetos <span className="font-normal text-muted-foreground">(opcionais)</span>
          </h3>
          <p className="text-sm text-muted-foreground">
            Mande quando tiver. Vários de uma vez contam como uma leitura só.
          </p>
          <div className="mt-2 divide-y">
            {OPCIONAIS.map(({ id, nome, le }) => {
              const lista = de(id);
              const liberado = canEdit && temBase;
              return (
                <Soltar
                  key={id}
                  ativo={liberado && !enviando}
                  onSoltar={(l) => void enviarPara(id, l)}
                  className="py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">{nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {lista.length ? le : `Ainda não tem arquivo · ${le}`}
                      </p>
                    </div>
                    {liberado && envio(id, nome, "Enviar")}
                    {canEdit && !temBase && <Badge variant="secondary">Depois do arquitetônico</Badge>}
                  </div>
                  {linhas(lista)}
                </Soltar>
              );
            })}
            {outros.length > 0 && (
              <div className="py-3">
                <p className="font-medium text-ink">Outros arquivos</p>
                {linhas(outros)}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <>
      {temPlanta ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Suspense fallback={<Esqueleto forma="detalhe" linhas={4} label="Carregando a planta" />}>
            <PlantaViewer
              planta={planta}
              nomes={nomes}
              onRenomear={
                canEdit
                  ? (pavimento, ambiente, nome) =>
                      renomear
                        .mutateAsync({ pavimento, ambiente, nome, salvos: nomes })
                        .catch(() =>
                          toast.error("O nome não foi salvo", { description: "Tente de novo em instantes." })
                        )
                  : undefined
              }
              onMarcar={
                canEdit
                  ? (pavimento, ambiente, etapa, situacao) =>
                      marcar
                        .mutateAsync({ pavimento, ambiente, etapa, situacao })
                        .catch(() =>
                          toast.error("O andamento não foi salvo", { description: "Tente de novo em instantes." })
                        )
                  : undefined
              }
            />
          </Suspense>
          <aside aria-label="Arquivos do projeto">{painel}</aside>
        </div>
      ) : (
        painel
      )}

      <LeituraDialog open={verLeitura} onOpenChange={setVerLeitura} obraId={obraId} arquivos={arquivos} />

      <ConfirmDialog
        open={!!aRemover}
        onOpenChange={(o) => !o && setARemover(null)}
        onConfirm={() => void confirmarRemocao()}
        title="Remover arquivo?"
        itemName={aRemover?.nome}
        description="O arquivo é apagado e não dá para recuperar."
        confirmText="Remover"
        loading={remover.isPending}
      />
    </>
  );
}
