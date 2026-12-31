import { lazy, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { FolhaCard } from "./FolhaCard";
import { temFormulario } from "./preencher";
import { SimpleEntityCard } from "./SimpleEntityCard";
import type { Draft, useChat } from "./useChat";

// Traz os formulários do app junto: só carrega quando há ficha na conversa.
const FichaCard = lazy(() => import("./FichaCard").then((m) => ({ default: m.FichaCard })));

type Props = {
  indice: number;
  draft: Draft;
  chat: Pick<
    ReturnType<typeof useChat>,
    "confirmarDraft" | "registrarCriado" | "cancelarDraft" | "desfazer" | "desfazerFolha"
  >;
};

/** O card de conferência de cada tipo de registro que o agente prepara. */
export function RascunhoCard({ indice, draft, chat }: Props) {
  const { entidade } = draft;
  // Tem formulário no app: a conversa resume e abre o mesmo formulário.
  if (temFormulario(entidade))
    return (
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-md" />}>
        <FichaCard draft={draft} entidade={entidade} chat={chat} />
      </Suspense>
    );
  if (entidade === "folha")
    return (
      <FolhaCard
        draft={draft}
        onConfirmar={chat.confirmarDraft}
        onCancelar={chat.cancelarDraft}
        onDesfazerFolha={chat.desfazerFolha}
      />
    );
  return (
    <SimpleEntityCard
      index={indice}
      draft={draft}
      entidade={entidade}
      onConfirmar={chat.confirmarDraft}
      onCancelar={chat.cancelarDraft}
      onDesfazer={chat.desfazer}
    />
  );
}
