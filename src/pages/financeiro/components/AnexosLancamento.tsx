import { isPaidStatus } from "@/lib/pagamento";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { useLancamentoAnexos, type LancamentoAnexo } from "@/hooks/useLancamentoAnexos";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { TIPOS_ANEXO } from "@/lib/anexosLancamento";
import { BotaoAnexar, SoltarAnexos, IconeAnexo, SeletorTipoAnexo } from "@/components/pagamento/AnexosCampo";

const rotulo = (a: LancamentoAnexo) => TIPOS_ANEXO.find((t) => t.value === a.tipo)?.label ?? "Outro";

/** Nota, boleto e comprovante no painel do lançamento (SPEC 199): abrir, anexar, trocar o tipo e excluir. */
export function AnexosLancamento({ lancamento: l, canEdit }: { lancamento: Lancamento; canEdit: boolean }) {
  const anexos = useLancamentoAnexos(l);
  const [excluir, setExcluir] = useState<LancamentoAnexo | null>(null);
  const lista = anexos.data ?? [];

  return (
    <section>
      <SoltarAnexos
        pago={isPaidStatus(l)}
        disabled={!canEdit || anexos.enviar.isPending}
        className="space-y-2"
        onEscolher={(novos) => anexos.enviar.mutate(novos)}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xs font-semibold text-muted-foreground">Anexos</h3>
          {canEdit && (
            <BotaoAnexar
              pago={isPaidStatus(l)}
              loading={anexos.enviar.isPending}
              onEscolher={(novos) => anexos.enviar.mutate(novos)}
            />
          )}
        </div>

        {anexos.isError ? (
          <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
            Não deu para carregar os anexos.
            <Button variant="outline" size="sm" onClick={() => void anexos.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : anexos.isLoading ? (
          <Esqueleto linhas={1} label="Buscando anexos" />
        ) : lista.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {canEdit ? "Sem anexos. Guarde aqui a nota, o boleto ou o comprovante." : "Sem anexos."}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {lista.map((a) => (
              <li key={a.id} className="flex items-center gap-2 px-3 py-2 max-sm:flex-wrap">
                <a
                  href={a.url ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-md max-sm:basis-full focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {a.mime.startsWith("image/") && a.url ? (
                    <img
                      src={a.url}
                      alt=""
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-md border object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/40">
                      <IconeAnexo mime={a.mime} />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span
                      className="line-clamp-2 text-sm font-medium [overflow-wrap:anywhere] hover:underline sm:line-clamp-1"
                      title={a.nome}
                    >
                      {a.nome}
                    </span>
                    {(a.grupo_parcela || !canEdit) && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {[!canEdit && rotulo(a), a.grupo_parcela && "vale para todas as parcelas"]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                </a>
                {canEdit && (
                  <>
                    <SeletorTipoAnexo
                      value={a.tipo}
                      nome={a.nome}
                      disabled={anexos.trocarTipo.isPending}
                      onChange={(tipo) => anexos.trocarTipo.mutate({ anexo: a, tipo })}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      aria-label={`Excluir ${a.nome}`}
                      onClick={() => setExcluir(a)}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <ConfirmDialog
          open={excluir !== null}
          onOpenChange={(v) => !v && setExcluir(null)}
          onConfirm={() => {
            if (excluir) anexos.remover.mutate(excluir);
            setExcluir(null);
          }}
          title="Excluir anexo"
          itemName={excluir?.nome}
          description={
            excluir?.grupo_parcela
              ? "O arquivo some de todas as parcelas desta compra. Não dá para desfazer."
              : "O arquivo é apagado de vez. Não dá para desfazer."
          }
          confirmText="Excluir"
          variant="destructive"
        />
      </SoltarAnexos>
    </section>
  );
}
