import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/Spinner";
import { cn } from "@/lib/utils";

/**
 * Único caminho de confirmação do app (ADR 0008, spec 003 onda 2).
 * Não montar AlertDialog cru para confirmar ação: use este componente.
 * `description` aceita ReactNode para os casos com contexto extra (valores,
 * consequências), sem precisar de dialog próprio.
 * `children` é o slot de campo dentro do diálogo (ex.: data de conclusão,
 * justificativa de atraso): o campo vive dentro do ConfirmDialog e o botão
 * só habilita quando o campo está válido (`confirmDisabled`), para o diálogo
 * nunca fechar sem executar a ação (Q5, lote estrutural dez/2026).
 */
const VERBO_QUE_APAGA = /^(Excluir|Remover|Apagar)\b/;
const NOME_CURTO = 60;

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  title: ReactNode;
  description: ReactNode;
  /**
   * Nome do registro afetado. Em "Excluir", "Remover" e "Apagar" entra no título
   * (Excluir obra "Casa Lima"?); nos demais casos, ou se for longo, fica acima da descrição.
   */
  itemName?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "destructive";
  /** Trava os botões e mostra spinner no confirmar durante a ação. */
  loading?: boolean;
  /** Texto ao lado do spinner enquanto `loading`. */
  loadingText?: string;
  /**
   * Não fecha sozinho no confirmar: quem chama fecha no sucesso. Use em ação
   * assíncrona em que o erro precisa deixar o diálogo aberto para tentar de novo.
   */
  keepOpen?: boolean;
  /** Trava só o confirmar (validação client do campo em `children`).
   *  Diferente de `loading`: não há ação em curso, o campo ainda não vale. */
  confirmDisabled?: boolean;
  /** Campo dentro do diálogo, entre a descrição e o rodapé. */
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  description,
  itemName,
  confirmText,
  cancelText = "Cancelar",
  variant = "destructive",
  loading = false,
  loadingText,
  keepOpen = false,
  confirmDisabled = false,
  children,
}: ConfirmDialogProps) {
  const verbo = typeof title === "string" ? VERBO_QUE_APAGA.exec(title)?.[1] : undefined;
  const nomeNoTitulo = !!verbo && !!itemName && itemName.length <= NOME_CURTO;
  const tituloFinal = verbo ? `${String(title).replace(/\?$/, "")}${nomeNoTitulo ? ` “${itemName}”` : ""}?` : title;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{tituloFinal}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              {itemName && !nomeNoTitulo && (
                <p className="font-medium text-foreground bg-muted rounded px-2 py-1 text-sm truncate">
                  &ldquo;{itemName}&rdquo;
                </p>
              )}
              {typeof description === "string" ? <p>{description}</p> : description}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children ? <div className="py-2">{children}</div> : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelText}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              if (keepOpen) e.preventDefault();
              onConfirm();
            }}
            disabled={loading || confirmDisabled}
            // Cor vem da variant do Button (token), nunca de paleta crua.
            className={cn(variant === "destructive" && buttonVariants({ variant: "destructive" }))}
          >
            {loading ? (
              <>
                <Spinner size="sm" className="text-current" />
                {loadingText && <span className="ml-2">{loadingText}</span>}
              </>
            ) : (
              (confirmText ?? verbo ?? "Confirmar")
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
