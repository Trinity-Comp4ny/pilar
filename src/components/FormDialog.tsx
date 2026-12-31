import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAlteracoesNaoSalvas } from "@/hooks/useAlteracoesNaoSalvas";
import { useMedirFormulario } from "@/hooks/useMedirFormulario";
import { cn } from "@/lib/utils";

/**
 * Modal de formulário padrão (Pilar Design System, seções 4 e 5).
 * Padroniza largura, footer Cancelar/Salvar, scroll e estado de envio. As
 * larguras oficiais são só sm/md/lg; não montar DialogContent + footer à mão.
 */
const SIZE = {
  sm: "max-w-sm", // confirmação, 1-2 campos
  md: "max-w-lg", // formulário padrão (default)
  lg: "max-w-3xl", // formulário denso, com colunas ou tabela interna
} as const;

interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  size?: keyof typeof SIZE;
  /** Disparado no submit do form (o preventDefault já é aplicado). */
  onSubmit: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  submitVariant?: "brand" | "destructive";
  /** Trava os botões e mostra spinner no submit durante a ação. */
  isPending?: boolean;
  /** Desabilita só o submit (validação client) sem estado de loading. */
  submitDisabled?: boolean;
  /** Dialog aberto de dentro de outro dialog (ex.: SettingsDialog, z-60): "z-70" nos dois. */
  zClassName?: string;
  /** "painel": abre na lateral no computador, para escrever sem perder a página de vista. */
  forma?: "modal" | "painel";
  /** Fecha direto mesmo com campo mexido: só para escolha sem nada a perder (exportar, filtrar). */
  semAvisoDeDescarte?: boolean;
  /** Para o que não está em campo (áudio gravado, foto, print): a tela diz que há algo a perder. */
  temAlteracao?: boolean;
  children: React.ReactNode;
}

/**
 * Conteúdo maior que o modal (notebook de tela baixa, anexos): o rodapé gruda embaixo, senão o Salvar
 * só aparece rolando. Modal que cabe na tela fica como sempre foi.
 */
function useRolagemNoModal() {
  const [rola, setRola] = React.useState(false);
  const observador = React.useRef<ResizeObserver | null>(null);
  const ref = React.useCallback((form: HTMLFormElement | null) => {
    observador.current?.disconnect();
    const modal = form?.parentElement;
    if (!form || !modal || typeof ResizeObserver === "undefined") return;
    observador.current = new ResizeObserver(() => setRola(modal.scrollHeight > modal.clientHeight + 1));
    observador.current.observe(form);
    observador.current.observe(modal);
  }, []);
  return { rola, ref };
}

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  onSubmit,
  submitLabel = "Salvar",
  cancelLabel = "Cancelar",
  submitVariant = "brand",
  isPending = false,
  submitDisabled = false,
  zClassName,
  forma,
  semAvisoDeDescarte = false,
  temAlteracao = false,
  children,
}: FormDialogProps) {
  const rolagem = useRolagemNoModal();
  const medir = useMedirFormulario(open, typeof title === "string" ? title : null);

  const alteracoes = useAlteracoesNaoSalvas(open);
  const [perguntando, setPerguntando] = React.useState(false);

  // Todo fechamento à mão (fora, Esc, X, Cancelar, alça) passa por aqui; salvar fecha pela tela e não passa.
  const alternar = (next: boolean) => {
    if (isPending) return;
    if (!next && !semAvisoDeDescarte && (temAlteracao || alteracoes.mudou())) {
      setPerguntando(true);
      return;
    }
    medir.aoAlternar(next, onOpenChange);
  };

  return (
    <Dialog open={open} onOpenChange={alternar}>
      {/* max-w vem por último no cn: tailwind-merge sobrepõe o default do DialogContent. */}
      <DialogContent forma={forma} className={cn(SIZE[size], zClassName)} overlayClassName={zClassName}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          ref={rolagem.ref}
          {...alteracoes.campos}
          onSubmit={(e) => {
            e.preventDefault();
            medir.aoEnviar();
            onSubmit();
          }}
          onChange={(e) => {
            medir.aoMexer(e);
            alteracoes.aoMudar(e);
          }}
          // min-w-0: o DialogContent é grid; sem isso um filho largo (tabela, grafo) estoura o modal.
          className="space-y-4 min-w-0"
        >
          {children}
          {/* Celular (SPEC 134): botões presos ao fim do painel, acima do teclado e da safe area. */}
          <DialogFooter
            data-rodape-formulario
            className={cn(
              rolagem.rola &&
                "md:sticky md:-bottom-6 md:z-10 md:-mx-6 md:-mb-6 md:border-t md:bg-background md:px-6 md:pb-6 md:pt-4",
              "max-md:sticky max-md:bottom-[calc(-1*max(1rem,env(safe-area-inset-bottom)))] max-md:z-10 max-md:-mx-4 max-md:-mb-[max(1rem,env(safe-area-inset-bottom))] max-md:border-t max-md:bg-background max-md:px-4 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:pt-3"
            )}
          >
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={isPending}>
                {cancelLabel}
              </Button>
            </DialogClose>
            <Button type="submit" variant={submitVariant} loading={isPending} disabled={submitDisabled}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      <ConfirmDialog
        open={open && perguntando}
        onOpenChange={setPerguntando}
        onConfirm={() => {
          setPerguntando(false);
          medir.aoAlternar(false, onOpenChange);
        }}
        title="Descartar alterações?"
        description="O que foi preenchido ainda não foi salvo."
        confirmText="Descartar alterações"
        cancelText="Continuar editando"
      />
    </Dialog>
  );
}
