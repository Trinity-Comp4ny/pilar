import { toast } from "sonner";
import type { ItemTrabalho } from "./useItensTrabalho";

type Gravacao = { etapa_id: string | null; status: ItemTrabalho["status"] };

type Dependencias = {
  etapas: { id: string; bucket: string | null }[];
  /** Avisa e devolve true quando a pessoa não pode mexer na tarefa. */
  bloqueado: (item: ItemTrabalho) => boolean;
  patchTarefa: (id: string, input: Gravacao) => void;
  atualizar: (args: { id: string; input: Gravacao }) => Promise<unknown>;
  recarregar: () => void;
};

/** O "Concluir" da lista no celular: manda a tarefa para a coluna de concluídas. */
export function criarConcluir({ etapas, bloqueado, patchTarefa, atualizar, recarregar }: Dependencias) {
  return (item: ItemTrabalho) => {
    const destino = etapas.find((e) => e.bucket === "concluida");
    if (!destino || item.tipo !== "tarefa" || bloqueado(item)) return;
    const gravar = (input: Gravacao) => {
      patchTarefa(item.id, input);
      return atualizar({ id: item.id, input });
    };
    void concluirComDesfazer(item, destino.id, gravar, recarregar);
  };
}

/**
 * Conclui a tarefa pelo gesto ou pelo menu do celular. Um deslize sai sem querer, então o aviso
 * oferece "Desfazer", que devolve a etapa e o status (coluna extra não muda o status sozinha).
 */
export async function concluirComDesfazer(
  item: ItemTrabalho,
  etapaConcluidaId: string,
  gravar: (input: Gravacao) => Promise<unknown>,
  recarregar: () => void
) {
  const anterior = { etapa_id: item.etapaId, status: item.status };
  const falhou = (mensagem: string) => {
    recarregar();
    toast.error(mensagem);
  };
  try {
    await gravar({ etapa_id: etapaConcluidaId, status: "concluida" });
    toast.success("Tarefa concluída.", {
      action: {
        label: "Desfazer",
        onClick: () => void gravar(anterior).catch(() => falhou("Não deu para desfazer.")),
      },
    });
  } catch {
    falhou("Não deu para concluir.");
  }
}
