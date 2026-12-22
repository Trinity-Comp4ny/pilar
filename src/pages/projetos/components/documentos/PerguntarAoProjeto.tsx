import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import { usePerguntarProjeto, type CitacaoDoProjeto } from "@/pages/projetos/hooks/usePerguntarProjeto";

const FONTE: Record<CitacaoDoProjeto["tipo"], { label: string; aba: string }> = {
  ata: { label: "Ata", aba: "coordenacao" },
  documento: { label: "Documento", aba: "documentos" },
  apontamento: { label: "Apontamento", aba: "coordenacao" },
  escopo: { label: "Escopo", aba: "escopo" },
  disciplina: { label: "Disciplina", aba: "disciplinas" },
};
const EXEMPLOS = [
  "O que ficou decidido na última reunião?",
  "Qual revisão está em uso no estrutural?",
  "O que falta resolver antes da entrega?",
];

/** Pergunta sobre o projeto, respondida só com o que está registrado e com o trecho de cada fonte (SPEC 189). */
export function PerguntarAoProjeto({ projetoId, onFechar }: { projetoId: string; onFechar: () => void }) {
  const id = useId();
  const perguntar = usePerguntarProjeto(projetoId);
  const [pergunta, setPergunta] = useState("");
  const [obsoletos, setObsoletos] = useState(false);
  const r = perguntar.data;
  const enviar = (texto: string) => {
    setPergunta(texto);
    perguntar.mutate({ pergunta: texto.trim(), incluirObsoletos: obsoletos });
  };

  return (
    <Sheet open onOpenChange={(aberto) => !aberto && onFechar()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <SheetHeader className="space-y-1 border-b p-5 pr-12 text-left">
          <SheetTitle>Perguntar ao projeto</SheetTitle>
          <SheetDescription>
            Procura em atas, documentos, apontamentos, escopo e disciplinas. Não lê o conteúdo dos arquivos. Cada
            pergunta usa créditos de IA.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 p-5">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              enviar(pergunta);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor={`${id}p`}>Sua pergunta</Label>
              <Textarea
                id={`${id}p`}
                rows={3}
                maxLength={500}
                value={pergunta}
                onChange={(e) => setPergunta(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Switch id={`${id}o`} checked={obsoletos} onCheckedChange={setObsoletos} />
                <Label htmlFor={`${id}o`} className="font-normal">
                  Incluir versões substituídas
                </Label>
              </div>
              <Button
                type="submit"
                variant="brand"
                size="sm"
                loading={perguntar.isPending}
                disabled={pergunta.trim().length < 5}
              >
                Perguntar
              </Button>
            </div>
          </form>

          {perguntar.isIdle && (
            <ul className="space-y-1" aria-label="Exemplos de pergunta">
              {EXEMPLOS.map((e) => (
                <li key={e}>
                  <button
                    type="button"
                    onClick={() => enviar(e)}
                    className="min-h-11 w-full rounded-md px-3 text-left text-sm text-ink-soft transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {e}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {perguntar.isPending && <Esqueleto forma="lista" linhas={3} label="Procurando nos registros do projeto" />}
          {perguntar.isError && (
            <p role="alert" className="text-sm text-danger-strong">
              {perguntar.error.message}
            </p>
          )}

          {r && (
            <section aria-label="Resposta" aria-live="polite" className="space-y-4 border-t pt-5">
              {r.resposta ? (
                <p className="whitespace-pre-line text-sm leading-relaxed">{r.resposta}</p>
              ) : (
                <div className="space-y-1 text-sm">
                  <p className="font-medium">Não há registro que responda isso.</p>
                  <p className="text-muted-foreground">
                    {r.total
                      ? "Confira com a equipe e registre a decisão numa ata ou num apontamento."
                      : "Este projeto ainda não tem atas, documentos nem apontamentos."}
                  </p>
                </div>
              )}
              {r.citacoes.length > 0 && (
                <ol className="divide-y rounded-lg border">
                  {r.citacoes.map((c, i) => (
                    <li key={`${c.id}${i}`} className="space-y-1.5 p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          to={`/projetos/${projetoId}#${FONTE[c.tipo].aba}`}
                          onClick={onFechar}
                          className="font-medium hover:underline"
                        >
                          {FONTE[c.tipo].label}: {c.titulo}
                        </Link>
                        {c.data && <span className="text-xs text-muted-foreground">{formatDate(c.data)}</span>}
                      </div>
                      <blockquote className="whitespace-pre-line border-l-2 pl-3 text-ink-soft">{c.trecho}</blockquote>
                      {c.obsoleta && <PontoStatus tom="danger">Versão obsoleta. Não use em obra.</PontoStatus>}
                    </li>
                  ))}
                </ol>
              )}
              {r.consultadas < r.total && (
                <p className="text-xs text-muted-foreground">
                  {`Foram lidos os ${r.consultadas} registros mais próximos da pergunta, de ${r.total}.`}
                </p>
              )}
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
