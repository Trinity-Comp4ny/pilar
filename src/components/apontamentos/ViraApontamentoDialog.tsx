import { useId, useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PRIORIDADES, type Prioridade } from "@/lib/apontamentos";
import { getRpcErrorMessage } from "@/lib/safeError";
import {
  useCriarDeOrigem,
  useDisciplinasParaApontar,
  type DadosDeOrigem,
  type OrigemApontamento,
} from "./useApontamentosDeOrigem";

/** Texto curto já serve de título; o longo fica na descrição, para a pessoa resumir. */
const TITULO_PRONTO = 80;

interface Props {
  projetoId: string;
  origem: OrigemApontamento;
  texto: string;
  onFechar: () => void;
}

export function ViraApontamentoDialog({ projetoId, origem, texto, onFechar }: Props) {
  const id = useId();
  const disciplinas = useDisciplinasParaApontar(projetoId);
  const criar = useCriarDeOrigem(projetoId, origem);
  const limpo = texto.trim();
  const [d, setD] = useState<DadosDeOrigem>({
    titulo: limpo.length <= TITULO_PRONTO ? limpo : "",
    descricao: limpo.length <= TITULO_PRONTO ? "" : limpo.slice(0, 4000),
    prioridade: "media",
    disciplinas: [],
  });
  const muda = (patch: Partial<DadosDeOrigem>) => setD((atual) => ({ ...atual, ...patch }));

  const enviar = async () => {
    try {
      await criar.mutateAsync(d);
      toast.success("Apontamento criado");
      onFechar();
    } catch (e) {
      toast.error("O apontamento não foi criado", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={onFechar}
      title="Criar apontamento"
      description="Entra na aba Coordenação do projeto, ligado a esta origem. O cliente não vê o apontamento."
      onSubmit={() => void enviar()}
      submitLabel="Criar apontamento"
      isPending={criar.isPending}
      submitDisabled={!d.titulo.trim() || d.disciplinas.length === 0}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}t`}>Título</Label>
          <Input
            id={`${id}t`}
            value={d.titulo}
            maxLength={200}
            placeholder="O que precisa ser resolvido"
            onChange={(e) => muda({ titulo: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Quem precisa resolver</Label>
          {disciplinas.isPending ? (
            <Esqueleto forma="texto" linhas={1} label="Carregando disciplinas" />
          ) : disciplinas.data?.length ? (
            <EscolhaChips
              multiplo
              ariaLabel="Disciplinas envolvidas"
              opcoes={disciplinas.data.map((x) => ({ value: x.id, label: x.nome }))}
              value={d.disciplinas}
              onChange={(v) => muda({ disciplinas: v })}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {disciplinas.isError
                ? "Não foi possível carregar as disciplinas."
                : "Cadastre as disciplinas do projeto antes de criar o apontamento."}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label>Prioridade</Label>
          <EscolhaChips
            ariaLabel="Prioridade"
            opcoes={PRIORIDADES}
            value={d.prioridade}
            onChange={(v) => muda({ prioridade: v as Prioridade })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}d`}>Descrição</Label>
          <Textarea
            id={`${id}d`}
            rows={4}
            value={d.descricao}
            maxLength={4000}
            onChange={(e) => muda({ descricao: e.target.value })}
          />
        </div>
      </div>
    </FormDialog>
  );
}
