import { useState } from "react";
import { toast } from "sonner";
import { CalendarCheck, MessageCircleQuestion, SquareCheck } from "lucide-react";
import { useAplicarPrevisao, usePedirConfirmacao, type Evidencia } from "@/hooks/useConfirmacoes";
import { formatDateShort } from "@/lib/dateUtils";
import { getSafeErrorMessage } from "@/lib/safeError";
import { ConfirmarDisciplinaDialog, type AlvoConfirmacao } from "@/components/confirmacao/ConfirmarDisciplinaDialog";

/**
 * Ações de confirmação para o menu da linha (SPEC 177): registrar, pedir e usar a previsão informada.
 * `dialogo` vai uma vez na tela. Só para disciplina aberta e gravada, por quem edita.
 */
export function useAcoesDeConfirmacao() {
  const [alvo, setAlvo] = useState<AlvoConfirmacao | null>(null);
  const pedir = usePedirConfirmacao();
  const aplicar = useAplicarPrevisao();

  const comAviso = async (acao: () => Promise<unknown>, ok: string, falha: string) => {
    try {
      await acao();
      toast.success(ok);
    } catch (e) {
      toast.error(falha, { description: getSafeErrorMessage(e) });
    }
  };

  const acoes = (d: AlvoConfirmacao, e: Evidencia | undefined) => [
    { label: "Registrar situação", icon: SquareCheck, onClick: () => setAlvo(d) },
    {
      label: e?.pedido_id ? "Pedido já enviado" : "Pedir confirmação",
      icon: MessageCircleQuestion,
      disabled: !!e?.pedido_id || pedir.isPending,
      onClick: () =>
        void comAviso(() => pedir.mutateAsync(d.disciplinaId), "Pedido enviado ao responsável", "Pedido não enviado"),
    },
    {
      label: e?.previsao ? `Usar previsão de ${formatDateShort(e.previsao)}` : "Usar previsão",
      icon: CalendarCheck,
      hidden: !e?.previsao || e.previsao_aplicada,
      onClick: () =>
        void comAviso(
          () => aplicar.mutateAsync({ confirmacaoId: e!.confirmacao_id }),
          "Prazo da disciplina atualizado",
          "Prazo não atualizado"
        ),
    },
  ];

  return { acoes, dialogo: <ConfirmarDisciplinaDialog alvo={alvo} onClose={() => setAlvo(null)} /> };
}
