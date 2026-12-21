import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ComentariosLista } from "@/components/atividades/ComentariosLista";
import { AtividadeComposer } from "@/components/atividades/AtividadeComposer";
import { useLeadPessoas } from "../hooks/useLeadPessoas";
import { useLeadAtividades } from "../hooks/useLeadAtividades";
import { useAuth } from "@/contexts/AuthContext";
import { BusyMark } from "@/components/motion/BusyMark";

const VISIVEIS = 5;

export function LeadAtividadesPanel({
  leadId,
  canEdit,
  comentarioDestacado,
  rodape,
}: {
  leadId: string;
  canEdit: boolean;
  comentarioDestacado?: string | null;
  /** Última linha do histórico (quando o lead nasceu). */
  rodape?: ReactNode;
}) {
  const { profile } = useAuth();
  const { data = [], isLoading, isError, refetch, adicionar, excluir } = useLeadAtividades(leadId);
  const { data: pessoas = [] } = useLeadPessoas();
  const autorNome = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  const [verTudo, setVerTudo] = useState(false);
  const comentarios = data.map((a) => ({
    id: a.id,
    texto: a.texto,
    autor: a.autor_nome,
    autorId: a.autor_id,
    data: a.ocorrido_em,
    mencionados: a.mencionados,
  }));
  // Mais recentes primeiro. O link de notificação pode apontar para uma antiga: mostra tudo.
  const recentes = [...comentarios].reverse();
  const visiveis = verTudo || comentarioDestacado ? recentes : recentes.slice(0, VISIVEIS);

  return (
    <section aria-label="Atividades do lead" className="flex flex-col gap-3 p-4">
      <h3 className="text-sm font-semibold">Histórico</h3>
      {canEdit && (
        <div>
          <AtividadeComposer
            pessoas={pessoas}
            placeholder="Anote uma ligação, reunião ou @mencione alguém"
            compacto
            onSubmit={async (texto, mencionados) => {
              await adicionar.mutateAsync({ texto, mencionados });
            }}
          />
        </div>
      )}
      <div className="divide-y divide-border/60" aria-live="polite">
        {isLoading ? (
          <BusyMark />
        ) : isError ? (
          <div role="alert" className="text-sm">
            Não foi possível carregar as atividades.
            <Button variant="ghost" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <ComentariosLista
            comentarios={visiveis}
            plano
            pessoas={pessoas}
            autorNome={autorNome}
            destacadoId={comentarioDestacado}
            vazio="Nada registrado ainda. Anote a ligação, a reunião ou o que ficou combinado."
            onExcluir={canEdit ? (id) => excluir.mutateAsync(id) : undefined}
          />
        )}
      </div>
      {visiveis.length < recentes.length && (
        <Button size="sm" variant="ghost" className="self-start" onClick={() => setVerTudo(true)}>
          Ver tudo ({recentes.length})
        </Button>
      )}
      {rodape}
    </section>
  );
}
