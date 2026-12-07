import { FormDialog } from "@/components/FormDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DISCIPLINAS_PROJETO, type DisciplinaProjeto } from "@/pages/obras/lib/disciplinaDoArquivo";

export type ArquivoParaEnviar = { arquivo: File; disciplina: DisciplinaProjeto | null };

type Props = {
  itens: ArquivoParaEnviar[];
  onChange: (itens: ArquivoParaEnviar[]) => void;
  onEnviar: () => void;
  isPending: boolean;
};

/** Confirma a disciplina de cada arquivo antes de enviar. */
export function EnvioProjetoDialog({ itens, onChange, onEnviar, isPending }: Props) {
  return (
    <FormDialog
      open={itens.length > 0}
      onOpenChange={(aberto) => !aberto && onChange([])}
      title="Qual a disciplina de cada arquivo?"
      description="Já preenchemos quando o nome do arquivo deixa claro."
      onSubmit={onEnviar}
      submitLabel="Enviar"
      isPending={isPending}
      submitDisabled={itens.some((i) => !i.disciplina)}
    >
      <ul className="max-h-[50vh] space-y-3 overflow-y-auto">
        {itens.map((item, indice) => (
          <li key={`${item.arquivo.name}-${indice}`} className="space-y-1">
            <p className="truncate text-sm font-medium text-ink">{item.arquivo.name}</p>
            <Select
              value={item.disciplina ?? ""}
              onValueChange={(v) =>
                onChange(itens.map((i, n) => (n === indice ? { ...i, disciplina: v as DisciplinaProjeto } : i)))
              }
            >
              <SelectTrigger aria-label={`Disciplina de ${item.arquivo.name}`}>
                <SelectValue placeholder="Escolha a disciplina" />
              </SelectTrigger>
              <SelectContent>
                {DISCIPLINAS_PROJETO.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </li>
        ))}
      </ul>
    </FormDialog>
  );
}
