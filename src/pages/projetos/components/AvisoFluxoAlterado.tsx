import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/FormDialog";
import { useAvisoDoFluxo, useResolverAvisoDoFluxo } from "@/pages/projetos/hooks/useAvisoDoFluxo";

const etapa = (n: number | null) => (n == null ? "sem etapa" : `etapa ${n}`);

/** No topo do projeto: o fluxo padrão está diferente do projeto. Nada muda sem alguém aceitar. */
export function AvisoFluxoAlterado({ projetoId, canEdit }: { projetoId: string; canEdit: boolean }) {
  const { data: aviso } = useAvisoDoFluxo(projetoId, canEdit);
  const resolver = useResolverAvisoDoFluxo(projetoId);
  const [aberto, setAberto] = useState(false);

  if (!canEdit || !aviso) return null;

  const { novas } = aviso.plano;
  const resumo = [
    novas.length > 0 ? `${novas.length} ${novas.length === 1 ? "disciplina nova" : "disciplinas novas"}` : null,
    aviso.mudancas.length > 0
      ? `${aviso.mudancas.length} ${aviso.mudancas.length === 1 ? "muda" : "mudam"} de etapa`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const decidir = (aplicar: boolean) =>
    resolver.mutate(
      { aviso, aplicar },
      {
        onSuccess: () => {
          setAberto(false);
          toast.success(aplicar ? "Projeto atualizado" : "Projeto mantido como está");
        },
        onError: () => toast.error("Não foi possível salvar. Tente de novo."),
      }
    );

  return (
    <>
      <div
        role="status"
        className="flex flex-col gap-3 rounded-lg border bg-muted px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <p className="font-semibold text-foreground">O fluxo "{aviso.nomeFluxo}" está diferente deste projeto</p>
          <p className="text-muted-foreground">{resumo}. Nada muda sem você aceitar.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" size="sm" disabled={resolver.isPending} onClick={() => decidir(false)}>
            Manter como está
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAberto(true)}>
            Ver mudanças
          </Button>
        </div>
      </div>

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        title="Mudanças do fluxo"
        description="Datas, andamento, disciplinas concluídas e etapas ajustadas neste projeto não mudam."
        size="sm"
        submitLabel="Atualizar projeto"
        isPending={resolver.isPending}
        onSubmit={() => decidir(true)}
      >
        <ul className="divide-y rounded-lg border text-sm">
          {novas.map((d) => (
            <li key={`nova-${d.nome}`} className="px-3 py-2">
              <p className="font-medium">{d.nome}</p>
              <p className="text-xs text-muted-foreground">Entra na {etapa(d.ordem_etapa)}</p>
            </li>
          ))}
          {aviso.mudancas.map((d) => (
            <li key={d.id} className="px-3 py-2">
              <p className="font-medium">{d.nome}</p>
              <p className="text-xs text-muted-foreground">
                Vai de {etapa(d.de)} para {etapa(d.para)}
              </p>
            </li>
          ))}
          {aviso.mantidas.map((d) => (
            <li key={d.id} className="px-3 py-2">
              <p className="font-medium">{d.nome}</p>
              <p className="text-xs text-muted-foreground">Fica onde está ({etapa(d.de)})</p>
            </li>
          ))}
        </ul>
      </FormDialog>
    </>
  );
}
