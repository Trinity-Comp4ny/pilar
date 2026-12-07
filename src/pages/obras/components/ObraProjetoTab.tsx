import { useRef, useState } from "react";
import { FileBox, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { PageLoader } from "@/components/motion/PageLoader";
import { StatusBadge } from "@/components/StatusBadge";
import { LeituraDialog } from "./LeituraDialog";
import { EnvioProjetoDialog, type ArquivoParaEnviar } from "./EnvioProjetoDialog";
import { disciplinaDoArquivo } from "@/pages/obras/lib/disciplinaDoArquivo";
import { formatDateTime, formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  conteudoRecusado,
  emLeitura,
  recusaDoArquivo,
  dispararLeitura,
  useEnviarArquivo,
  useObraProjetoArquivos,
  useRemoverArquivo,
  type ProjetoArquivo,
} from "@/pages/obras/hooks/useObraProjetoArquivos";

type Props = { obraId: string; empresaId: string; canEdit: boolean };

const tamanho = (bytes: number) => `${formatDecimal(Math.max(bytes / 1024 / 1024, 0.1), 1)} MB`;

export function ObraProjetoTab({ obraId, empresaId, canEdit }: Props) {
  const { data: arquivos = [], isLoading, isError, refetch } = useObraProjetoArquivos(obraId);
  const enviar = useEnviarArquivo(obraId, empresaId);
  const remover = useRemoverArquivo(obraId);
  const input = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const [paraEnviar, setParaEnviar] = useState<ArquivoParaEnviar[]>([]);
  const [verLeitura, setVerLeitura] = useState(false);
  const [aRemover, setARemover] = useState<ProjetoArquivo | null>(null);

  // Recusa o que não serve antes de perguntar a disciplina.
  const escolher = async (lista: FileList | null) => {
    const aceitos: ArquivoParaEnviar[] = [];
    for (const arquivo of Array.from(lista ?? [])) {
      const repetido = arquivos.some((a) => a.nome === arquivo.name && a.tamanho_bytes === arquivo.size);
      const recusa =
        recusaDoArquivo(arquivo) ??
        (repetido
          ? "Este arquivo já foi enviado nesta obra."
          : await conteudoRecusado(arquivo).catch(() => "Não foi possível abrir o arquivo."));
      if (recusa) toast.error(arquivo.name, { description: recusa });
      else aceitos.push({ arquivo, disciplina: disciplinaDoArquivo(arquivo.name) });
    }
    setParaEnviar(aceitos);
  };

  // Um por vez: arquivo grande em paralelo derruba conexão de canteiro.
  const enviarTodos = async () => {
    let enviados = 0;
    for (const { arquivo, disciplina } of paraEnviar) {
      if (!disciplina) continue;
      try {
        await enviar.mutateAsync({ arquivo, disciplina });
        enviados++;
        setVerLeitura(true);
      } catch {
        toast.error("Não foi possível enviar", { description: arquivo.name });
      }
    }
    setParaEnviar([]);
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

  if (isLoading) return <PageLoader />;
  if (isError)
    return (
      <EmptyState
        icon={FileBox}
        title="Não foi possível carregar os arquivos"
        description="Confira a conexão e tente de novo."
        action={{ label: "Tentar de novo", onClick: () => void refetch() }}
      />
    );

  return (
    <div className="space-y-4">
      {canEdit && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastando(false);
            if (!enviar.isPending) void escolher(e.dataTransfer.files);
          }}
          className={cn(
            "flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-card px-4 py-8 text-center",
            arrastando && "border-brand bg-brand/5"
          )}
        >
          <p className="font-medium text-ink">Arraste os arquivos DWG e IFC</p>
          <p className="text-sm text-muted-foreground">
            DWG dá o controle por ambiente. IFC dá o 3D e o controle por elemento. Até 200 MB por arquivo.
          </p>
          <Button variant="brand" size="sm" loading={enviar.isPending} onClick={() => input.current?.click()}>
            <Upload className="mr-1.5 h-4 w-4" />
            Escolher arquivos
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            accept=".dwg,.ifc"
            aria-label="Arquivos de projeto"
            className="hidden"
            onChange={(e) => {
              void escolher(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {arquivos.some(emLeitura) && (
        <Button variant="outline" size="sm" onClick={() => setVerLeitura(true)}>
          Acompanhar a leitura
        </Button>
      )}

      {arquivos.length === 0 ? (
        <EmptyState
          icon={FileBox}
          title="Nenhum arquivo de projeto"
          description="Os arquivos enviados aparecem aqui, com a situação da leitura de cada um."
        />
      ) : (
        <Card className="rounded-2xl">
          <CardContent className="divide-y p-0">
            {arquivos.map((a) => (
              <div key={a.id} className="flex items-center gap-3 p-4">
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
            ))}
          </CardContent>
        </Card>
      )}

      <EnvioProjetoDialog
        itens={paraEnviar}
        onChange={setParaEnviar}
        onEnviar={() => void enviarTodos()}
        isPending={enviar.isPending}
      />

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
    </div>
  );
}
