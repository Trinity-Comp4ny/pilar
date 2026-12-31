import { ContaFormDialog } from "@/pages/financeiro/components/ContaFormDialog";
import { CartaoFormDialog } from "@/pages/financeiro/components/CartaoFormDialog";
import { useCarteiraForm, type CartaoInicial, type ContaInicial } from "@/pages/financeiro/hooks/useCarteiraForm";
import { useFinanceAuxData } from "@/pages/financeiro/hooks/useFinanceAuxData";

type Props<T> = { inicial: T; onFechar: () => void; onCriado: (id: string) => void };

/** Formulário de conta da Carteira, aberto fora dela. */
export function FormularioConta({ inicial, onFechar, onCriado }: Props<ContaInicial>) {
  const { conta } = useCarteiraForm({ conta: inicial, aoFechar: onFechar, aoCriar: onCriado });
  return <ContaFormDialog {...conta.props} />;
}

/** Formulário de cartão da Carteira, aberto fora dela. */
export function FormularioCartao({ inicial, onFechar, onCriado }: Props<CartaoInicial>) {
  const { cartao } = useCarteiraForm({ cartao: inicial, aoFechar: onFechar, aoCriar: onCriado });
  const { contas } = useFinanceAuxData("despesa");
  return <CartaoFormDialog {...cartao.props} contas={contas} />;
}
