import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RowActions } from "@/components/data/RowActions";
import { formatNumber } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { BlocoDeFotos, BlocoDeItens } from "./Blocos";
import type { AmbientePassaporte, DadosPassaporte } from "@/lib/passaporte/conteudo";
import type { EdicaoDoPassaporte } from "./useEditarPassaporte";

interface Props {
  obraId: string;
  ambiente: AmbientePassaporte;
  dados: DadosPassaporte;
  edicao: EdicaoDoPassaporte;
  canEdit: boolean;
  onEditar: () => void;
  onExcluido: () => void;
}

export function AmbienteDetalhe({ obraId, ambiente: a, dados, edicao, canEdit, onEditar, onExcluido }: Props) {
  const [apagando, setApagando] = useState(false);
  const doBloco = { ambienteId: a.id, dados, edicao, canEdit };
  const detalhe = [a.pavimento, a.area_m2 && `${formatNumber(Number(a.area_m2), 2)} m²`].filter(Boolean).join(" · ");

  const apagar = async () => {
    try {
      await edicao.excluir.mutateAsync({ tabela: "obra_passaporte_ambiente", id: a.id });
      setApagando(false);
      onExcluido();
    } catch (e) {
      toast.error("Não foi possível excluir o ambiente", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-base font-semibold text-ink">{a.nome}</h2>
          {detalhe && <p className="text-sm text-muted-foreground">{detalhe}</p>}
          {a.observacoes && <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{a.observacoes}</p>}
        </div>
        {canEdit && (
          <RowActions
            label={a.nome}
            actions={[
              { label: "Editar nome, área e observações", icon: Pencil, onClick: onEditar },
              { label: "Excluir", icon: Trash2, onClick: () => setApagando(true), destructive: true },
            ]}
          />
        )}
      </header>
      <BlocoDeFotos obraId={obraId} {...doBloco} ambienteNome={a.nome} />
      <BlocoDeItens
        {...doBloco}
        tipo="material"
        vazio="Piso, tinta, louça: com a marca, o dono sabe o que recomprar."
      />
      <BlocoDeItens {...doBloco} tipo="garantia" vazio="Quem responde pelo quê, e até quando." />
      <BlocoDeItens {...doBloco} tipo="manutencao" vazio="O que o dono precisa cuidar neste ambiente." />
      <ConfirmDialog
        open={apagando}
        onOpenChange={setApagando}
        onConfirm={() => void apagar()}
        title="Excluir ambiente?"
        itemName={a.nome}
        description="As fotos, os materiais e as garantias deste ambiente saem do passaporte. As fotos continuam no diário da obra."
        confirmText="Excluir"
        loading={edicao.excluir.isPending}
        keepOpen
      />
    </div>
  );
}
