import { useCallback, useEffect, useRef, type FormEvent } from "react";
import { analytics } from "@/lib/analytics";

/**
 * Mede onde as pessoas desistem de um formulário em modal (SPEC 125): aberto, enviado ou
 * abandonado (fechou à mão com campo mexido). Conta campos, nunca lê o que foi digitado.
 * O `FormDialog` já usa; modal montado à mão chama o hook.
 *
 * `aoFechar` vai no Cancelar, no X e no Esc, não no fechamento depois de salvar.
 */
export function useMedirFormulario(open: boolean, titulo: string | null) {
  const mexidos = useRef(new Set<EventTarget>());
  const tentouSalvar = useRef(false);
  const rotulo = useRef(titulo);

  useEffect(() => {
    rotulo.current = titulo;
  }, [titulo]);

  useEffect(() => {
    if (!open) return;
    mexidos.current.clear();
    tentouSalvar.current = false;
    analytics.track("formulario_aberto", { rotulo: rotulo.current });
  }, [open]);

  const aoMexer = useCallback((e: FormEvent) => void mexidos.current.add(e.target), []);

  const aoEnviar = useCallback(() => {
    tentouSalvar.current = true;
    analytics.track("formulario_enviado", { rotulo: rotulo.current });
  }, []);

  const aoFechar = useCallback(() => {
    if (mexidos.current.size === 0) return;
    analytics.track("formulario_abandonado", {
      rotulo: rotulo.current,
      campos_mexidos: mexidos.current.size,
      tentou_salvar: tentouSalvar.current,
    });
  }, []);

  /** Para o `onOpenChange` do `Dialog`: X, Esc e clique fora contam como fechar à mão. */
  const aoAlternar = useCallback(
    (proximo: boolean, onOpenChange: (open: boolean) => void) => {
      if (!proximo) aoFechar();
      onOpenChange(proximo);
    },
    [aoFechar]
  );

  return { aoMexer, aoEnviar, aoFechar, aoAlternar };
}
