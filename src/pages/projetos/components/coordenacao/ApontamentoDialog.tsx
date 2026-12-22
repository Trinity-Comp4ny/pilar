import { useId, useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getRpcErrorMessage } from "@/lib/safeError";
import { useApontamentoMutations, type DadosApontamento } from "@/pages/projetos/hooks/useApontamentos";
import { useDocumentos } from "@/pages/projetos/hooks/useDocumentos";
import { CATEGORIAS, codigo, PRIORIDADES, type Apontamento, type Prioridade } from "@/pages/projetos/lib/apontamentos";

interface Props {
  projetoId: string;
  /** Sem ele, cria. */
  apontamento?: Apontamento;
  disciplinas: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  /** Preenchimento inicial, para revisar o que veio de uma ata. */
  inicial?: Partial<DadosApontamento>;
  /** Troca o destino do envio (ex.: criar a partir da sugestão). */
  enviarPara?: (dados: DadosApontamento) => Promise<unknown>;
  /** Depois de gravar, com o título final. */
  onSalvo?: (titulo: string) => void;
  onFechar: () => void;
}

const SEM = "sem";

/** Criar ou editar um apontamento (SPEC 186). Título, disciplinas e prioridade bastam. */
export function ApontamentoDialog({
  projetoId,
  apontamento: a,
  disciplinas,
  pessoas,
  inicial,
  enviarPara,
  onSalvo,
  onFechar,
}: Props) {
  const id = useId();
  const { salvar } = useApontamentoMutations(projetoId);
  const versoes = (useDocumentos(projetoId).data ?? []).flatMap((doc) =>
    doc.documento_versoes.map((v) => ({ id: v.id, nome: `${doc.codigo} ${v.revisao}` }))
  );
  const [enviando, setEnviando] = useState(false);
  const [d, setD] = useState<DadosApontamento>({
    titulo: a?.titulo ?? inicial?.titulo ?? "",
    descricao: a?.descricao ?? inicial?.descricao ?? "",
    categoria: a?.categoria ?? inicial?.categoria ?? "interferencia",
    prioridade: a?.prioridade ?? inicial?.prioridade ?? "media",
    local: a?.local ?? "",
    evidencia: a?.evidencia ?? inicial?.evidencia ?? "",
    responsavel_id: a?.responsavel_id ?? inicial?.responsavel_id ?? "",
    prazo: a?.prazo ?? inicial?.prazo ?? "",
    documento_versao_id: a?.documento_versao_id ?? inicial?.documento_versao_id ?? "",
    disciplinas: a?.apontamento_disciplinas.map((x) => x.disciplina_id) ?? inicial?.disciplinas ?? [],
  });
  const muda = (patch: Partial<DadosApontamento>) => setD((atual) => ({ ...atual, ...patch }));

  const enviar = async () => {
    setEnviando(true);
    try {
      await (enviarPara ? enviarPara(d) : salvar.mutateAsync({ id: a?.id, dados: d }));
      toast.success(a ? "Apontamento atualizado" : "Apontamento criado");
      onSalvo?.(d.titulo.trim());
      onFechar();
    } catch (e) {
      toast.error("O apontamento não foi salvo", { description: getRpcErrorMessage(e, "Tente de novo.") });
      setEnviando(false);
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={onFechar}
      title={a ? `Editar ${codigo(a.numero)}` : "Novo apontamento"}
      onSubmit={() => void enviar()}
      submitLabel={a ? "Salvar" : "Criar apontamento"}
      isPending={enviando}
      submitDisabled={!d.titulo.trim() || d.disciplinas.length === 0}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}t`}>Título</Label>
          <Input
            id={`${id}t`}
            value={d.titulo}
            maxLength={200}
            placeholder="Shaft hidráulico cruza a viga V12"
            onChange={(e) => muda({ titulo: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Disciplinas envolvidas</Label>
          <EscolhaChips
            multiplo
            ariaLabel="Disciplinas envolvidas"
            opcoes={disciplinas.map((x) => ({ value: x.id, label: x.nome }))}
            value={d.disciplinas}
            onChange={(v) => muda({ disciplinas: v })}
          />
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
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}r`}>Responsável</Label>
            <Select value={d.responsavel_id || SEM} onValueChange={(v) => muda({ responsavel_id: v === SEM ? "" : v })}>
              <SelectTrigger id={`${id}r`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM}>A definir</SelectItem>
                {pessoas.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}p`}>Prazo</Label>
            <DatePicker id={`${id}p`} atalhosDePrazo value={d.prazo} onChange={(v) => muda({ prazo: v ?? "" })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}c`}>Categoria</Label>
            <Select value={d.categoria} onValueChange={(v) => muda({ categoria: v })}>
              <SelectTrigger id={`${id}c`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIAS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}l`}>Local</Label>
            <Input
              id={`${id}l`}
              value={d.local}
              maxLength={200}
              placeholder="2º pavimento, Banheiro 2"
              onChange={(e) => muda({ local: e.target.value })}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}d`}>Descrição</Label>
          <Textarea
            id={`${id}d`}
            rows={3}
            value={d.descricao}
            maxLength={4000}
            onChange={(e) => muda({ descricao: e.target.value })}
          />
        </div>
        {versoes.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor={`${id}v`}>Documento</Label>
            <Select
              value={d.documento_versao_id || SEM}
              onValueChange={(v) => muda({ documento_versao_id: v === SEM ? "" : v })}
            >
              <SelectTrigger id={`${id}v`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM}>Nenhum</SelectItem>
                {versoes.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor={`${id}e`}>Onde está a evidência</Label>
          <Input
            id={`${id}e`}
            value={d.evidencia}
            maxLength={300}
            placeholder="Prancha EST-05, revisão 03, corte BB"
            onChange={(e) => muda({ evidencia: e.target.value })}
          />
        </div>
      </div>
    </FormDialog>
  );
}
