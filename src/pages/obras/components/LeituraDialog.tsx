import { AlertTriangle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BusyMark } from "@/components/motion/BusyMark";
import { cn } from "@/lib/utils";
import { emLeitura, useObraProjetoEtapas, type ProjetoArquivo } from "@/pages/obras/hooks/useObraProjetoArquivos";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; obraId: string; arquivos: ProjetoArquivo[] };
type Passo = { id: string; texto: string; detalhe?: string | null; estado: string };

const COR: Record<string, string> = {
  ok: "bg-positive/10 text-positive-strong",
  agora: "bg-info-soft text-info-strong",
  alerta: "bg-warning-soft text-warning-strong",
};

/** Leitura ao vivo. Fechar não interrompe nada: quem lê é o servidor. */
export function LeituraDialog({ open, onOpenChange, obraId, arquivos }: Props) {
  const { data: etapas = [] } = useObraProjetoEtapas(obraId, open);
  const lendo = arquivos.some(emLeitura);
  const passos: Passo[] = [
    {
      id: "recebidos",
      texto: arquivos.length === 1 ? "1 arquivo recebido" : `${arquivos.length} arquivos recebidos`,
      detalhe: arquivos.map((a) => a.nome).join(", "),
      estado: "ok",
    },
    ...etapas,
  ];
  if (lendo && !etapas.some((e) => e.estado === "agora"))
    passos.push({ id: "fila", texto: "Aguardando a leitura", estado: "agora" });
  if (!lendo) passos.push({ id: "fim", texto: "Leitura concluída", estado: "ok" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{lendo ? "Lendo o projeto" : "Projeto lido"}</DialogTitle>
          <DialogDescription>
            {lendo ? "Pode fechar e continuar trabalhando. Avisamos quando ficar pronto." : "Veja a lista de arquivos."}
          </DialogDescription>
        </DialogHeader>
        <ol className="max-h-[50vh] space-y-3 overflow-y-auto" aria-live="polite">
          {passos.map((p) => (
            <li key={p.id} className="flex gap-3">
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                  COR[p.estado] ?? COR.ok
                )}
              >
                {p.estado === "agora" ? (
                  <BusyMark />
                ) : p.estado === "alerta" ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{p.texto}</p>
                {p.detalhe && <p className="break-words text-xs text-muted-foreground">{p.detalhe}</p>}
              </div>
            </li>
          ))}
        </ol>
        <div className="flex justify-end">
          <Button variant="brand" onClick={() => onOpenChange(false)}>
            {lendo ? "Continuar em segundo plano" : "Fechar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
