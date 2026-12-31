import { AditivoCard } from "./AditivoCard";
import { CartaoCard } from "./CartaoCard";
import { FolhaCard } from "./FolhaCard";
import { LancamentoCard } from "./LancamentoCard";
import { LeadConfirmationCard } from "./LeadConfirmationCard";
import { ProjetoConfirmationCard } from "./ProjetoConfirmationCard";
import { SimpleEntityCard } from "./SimpleEntityCard";
import type { Draft, useChat } from "./useChat";

type Props = {
  indice: number;
  draft: Draft;
  chat: Pick<ReturnType<typeof useChat>, "confirmarDraft" | "cancelarDraft" | "desfazer" | "desfazerFolha">;
};

/** O card de conferência de cada tipo de registro que o agente prepara. */
export function RascunhoCard({ indice, draft, chat }: Props) {
  const props = {
    index: indice,
    draft,
    onConfirmar: chat.confirmarDraft,
    onCancelar: chat.cancelarDraft,
    onDesfazer: chat.desfazer,
  };
  switch (draft.entidade) {
    case "projeto":
      return <ProjetoConfirmationCard {...props} />;
    case "receita":
    case "despesa":
      return <LancamentoCard {...props} tipo={draft.entidade} />;
    case "cartao":
      return <CartaoCard {...props} />;
    case "folha":
      return (
        <FolhaCard
          draft={draft}
          onConfirmar={chat.confirmarDraft}
          onCancelar={chat.cancelarDraft}
          onDesfazerFolha={chat.desfazerFolha}
        />
      );
    case "cliente":
    case "fornecedor":
    case "categoria":
    case "conta":
    case "centro_custo":
    case "pessoa":
    case "proposta":
    case "marco":
    case "disciplina":
      return <SimpleEntityCard {...props} entidade={draft.entidade} />;
    case "aditivo":
      return <AditivoCard {...props} />;
    default:
      return <LeadConfirmationCard {...props} />;
  }
}
