import { useProjetoDisciplinas } from "@/hooks/useProjetoDisciplinas";
import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDetailPanels } from "@/components/ui/responsive-detail-panels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { LabelsEditor } from "@/components/LabelsEditor";
import { LinksEditor, type LinkItem } from "@/components/LinksEditor";
import { mencionaTodos } from "@/lib/mencoes";
import { AtividadeComposer } from "@/components/atividades/AtividadeComposerComMencoes";
import { SeletorResponsaveis } from "@/components/SeletorResponsaveis";
import { HorasMinutosField } from "@/components/HorasMinutosField";
import { HorarioTarefa } from "@/components/tarefas/HorarioTarefa";
import { hhmm, horarioInvalido } from "@/lib/tarefas/horario";
import {
  Calendar,
  CheckSquare,
  Circle,
  Clock,
  Flag,
  FolderOpen,
  HardHat,
  MessageSquare,
  Tag,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PRIORIDADE_LABEL,
  PRIORIDADE_ORDER,
  corDaEtapa,
  type Prioridade,
  type StatusBucket,
} from "@/lib/tarefas/status";
import type { Etapa } from "@/hooks/tarefas/useEtapas";
import type { Comentario, PessoaOpcao, TarefaInput, TarefaItem } from "@/hooks/tarefas/useTarefas";
import type { ServicoObra } from "@/lib/tarefas/servicoObra";
import { apagarNotificacoesComentario, notificarMencao } from "@/lib/notificarMencao";
import { ComentariosLista } from "@/components/atividades/ComentariosLista";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { useComentarioAutoria } from "@/hooks/useComentarioAutoria";

const SEM = "__none__";

/** Linha de propriedade no padrão ClickUp: ícone + rótulo cinza + controle. */
function Prop({
  icon: Icon,
  label,
  className,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="flex w-28 shrink-0 items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4" />
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function DisciplinaField({
  projetoId,
  disciplinaId,
  setDisciplinaId,
  readOnly,
}: {
  projetoId: string;
  disciplinaId: string | null;
  setDisciplinaId: (id: string | null) => void;
  readOnly: boolean;
}) {
  const { data: disciplinas, isPending, isError } = useProjetoDisciplinas(projetoId);
  return (
    <Prop icon={FolderOpen} label="Disciplina">
      <Select
        value={disciplinaId ?? SEM}
        onValueChange={(v) => setDisciplinaId(v === SEM ? null : v)}
        disabled={readOnly || isPending || isError}
      >
        <SelectTrigger aria-label="Disciplina">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM}>Sem disciplina</SelectItem>
          {disciplinas?.map(
            (disciplina) =>
              disciplina.id && (
                <SelectItem key={disciplina.id} value={disciplina.id}>
                  {disciplina.nome}
                </SelectItem>
              )
          )}
        </SelectContent>
      </Select>
    </Prop>
  );
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preenchida = edição; ausente = criação. */
  tarefa?: TarefaItem | null;
  pessoas: PessoaOpcao[];
  projetos: PessoaOpcao[];
  /** Colunas (etapas) do quadro, para o campo de status. */
  etapas: Etapa[];
  /** Etapa inicial numa nova tarefa (coluna onde ela nasce). */
  defaultEtapaId?: string | null;
  /** Prazo inicial numa nova tarefa (AAAA-MM-DD), ex.: o dia clicado na Agenda. */
  defaultPrazo?: string | null;
  /** Nome inicial numa nova tarefa, ex.: o que já foi digitado no quadro curto da Agenda. */
  defaultTitulo?: string;
  projetoFixoId?: string;
  defaultDisciplinaId?: string;
  defaultDescricao?: string;
  /** Responsável default numa nova tarefa (a pessoa do usuário). */
  defaultResponsavelId: string | null;
  /** Só admin escolhe o responsável; os demais criam já atribuído a si. */
  podeEscolherResponsavel?: boolean;
  /** Nome de quem assina os comentários novos (a pessoa do usuário). */
  autorNome: string;
  /** Devolve o id da tarefa salva (na criação, o id novo) para notificar menções. */
  onSave: (input: TarefaInput) => Promise<string | null>;
  saving: boolean;
  /** Sem permissão de edição: mostra os detalhes, sem salvar. */
  readOnly?: boolean;
  /** Serviços do cronograma da obra ("Fase › Etapa › Serviço"). Com a lista, o formulário mostra o campo. */
  servicosObra?: ServicoObra[];
  /** Comentário de destino de um link de notificação: rola até ele e destaca (spec 103). */
  comentarioDestacado?: string | null;
};

/**
 * Corpo do form. Inicializa o estado pelas props (sem efeito de sincronização):
 * o pai remonta este componente por `key` a cada abertura, dando estado limpo.
 * Mesmo layout do detalhe de disciplina (spec 013/014): propriedades à esquerda,
 * atividades à direita, painéis redimensionáveis.
 */
function TarefaFormBody({
  tarefa,
  pessoas,
  projetos,
  etapas,
  defaultEtapaId,
  defaultPrazo,
  defaultTitulo,
  projetoFixoId,
  defaultDisciplinaId,
  defaultDescricao,
  defaultResponsavelId,
  podeEscolherResponsavel = true,
  autorNome,
  onOpenChange,
  onSave,
  saving,
  readOnly = false,
  comentarioDestacado,
  servicosObra,
}: Omit<Props, "open">) {
  const [titulo, setTitulo] = useState(tarefa?.titulo ?? defaultTitulo ?? "");
  const [descricao, setDescricao] = useState(tarefa?.descricao ?? defaultDescricao ?? "");
  // Status = coluna (etapa) do quadro. Editável aqui e por drag no board; ambos
  // gravam etapa_id + o bucket derivado da coluna. Cai na etapa passada, na do
  // item em edição, ou na primeira "A fazer".
  const etapasOrdenadas = [...etapas].sort((a, b) => a.ordem - b.ordem);
  const etapaFallback = etapasOrdenadas.find((e) => e.bucket === "a_fazer")?.id ?? etapasOrdenadas[0]?.id ?? null;
  const [etapaId, setEtapaId] = useState<string | null>(tarefa?.etapa_id ?? defaultEtapaId ?? etapaFallback);
  const statusDaEtapa = (id: string | null): StatusBucket =>
    etapasOrdenadas.find((e) => e.id === id)?.bucket ?? tarefa?.status ?? "a_fazer";
  const [prioridade, setPrioridade] = useState<Prioridade>(tarefa?.prioridade ?? "media");
  const [responsaveis, setResponsaveis] = useState<string[]>(
    tarefa ? tarefa.responsaveis.map((r) => r.id) : defaultResponsavelId ? [defaultResponsavelId] : []
  );
  const [projetoId, setProjetoId] = useState<string | null>(tarefa?.projeto_id ?? projetoFixoId ?? null);
  const [disciplinaId, setDisciplinaId] = useState(tarefa?.projeto_disciplina_id ?? defaultDisciplinaId ?? null);
  const [retrabalho, setRetrabalho] = useState(tarefa?.retrabalho ?? false);
  const [servicoId, setServicoId] = useState<string | null>(tarefa?.obra_frente_id ?? null);
  const [prazo, setPrazo] = useState(tarefa?.prazo ?? defaultPrazo ?? "");
  const [horario, setHorario] = useState({ inicio: hhmm(tarefa?.hora_inicio), fim: hhmm(tarefa?.hora_fim) });
  const [horas, setHoras] = useState<number | null>(tarefa?.horas_estimadas ?? null);
  const [horasReais, setHorasReais] = useState<number | null>(tarefa?.horas_reais ?? null);
  const [labels, setLabels] = useState<string[]>(tarefa?.labels ?? []);
  const [links, setLinks] = useState<LinkItem[]>(tarefa?.links ?? []);
  const [comentarios, setComentarios] = useState<Comentario[]>(tarefa?.comentarios ?? []);
  const { autorId } = useComentarioAutoria(autorNome);
  // Menções de comentários adicionados nesta sessão do dialog, ainda não notificadas: só
  // notifica quando o Salvar do rodapé persistir de fato (comentário de tarefa não salva sozinho
  // como em Projeto/Disciplina), e só as novas — reabrir uma tarefa antiga não deve renotificar.
  const [pendentesMencao, setPendentesMencao] = useState<{ id: string; texto: string; mencionados: string[] }[]>([]);

  // O nome é o único campo obrigatório. O botão Salvar não some em silêncio quando ele falta
  // (feedback da VRZ, 17/10: "o botão salvar não acende"): clicar mostra o erro e foca o campo.
  const tituloRef = useRef<HTMLInputElement>(null);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const tituloVazio = titulo.trim().length === 0;
  const mostrarErroTitulo = tentouSalvar && tituloVazio;
  const podeSalvar = !readOnly && !saving;

  const adicionarComentario = (texto: string, mencionados: string[]) => {
    const t = texto.trim();
    if (!t) return;
    const id = crypto.randomUUID();
    setComentarios((prev) => [
      ...prev,
      {
        id,
        texto: t,
        autor: autorNome,
        autorId,
        data: new Date().toISOString(),
        mencionados: mencionados.length ? mencionados : undefined,
      },
    ]);
    if (mencionados.length || mencionaTodos(t)) setPendentesMencao((prev) => [...prev, { id, texto: t, mencionados }]);
  };

  // Comentários apagados nesta sessão do dialog: a notificação deles só sai do sino depois que
  // o Salvar gravar a lista sem eles (a RPC recusa enquanto o comentário existe no banco).
  const [apagados, setApagados] = useState<string[]>([]);

  const salvar = async () => {
    if (!podeSalvar) return;
    if (tituloVazio) {
      setTentouSalvar(true);
      tituloRef.current?.focus();
      return;
    }
    if (prazo && horarioInvalido(horario.inicio, horario.fim)) return;
    const tarefaId = await onSave({
      titulo: titulo.trim(),
      descricao: descricao.trim() || null,
      status: statusDaEtapa(etapaId),
      etapa_id: etapaId,
      prioridade,
      responsaveis,
      projeto_id: projetoId,
      ...(projetoId || tarefa?.projeto_disciplina_id ? { projeto_disciplina_id: disciplinaId } : {}),
      ...(projetoId || tarefa?.retrabalho ? { retrabalho } : {}),
      // Só manda o serviço quando o formulário o oferece: fora da obra o campo nem existe.
      ...(servicosObra ? { obra_frente_id: servicoId } : {}),
      prazo: prazo || null,
      hora_inicio: (prazo && horario.inicio) || null,
      hora_fim: (prazo && horario.inicio && horario.fim) || null,
      horas_estimadas: horas,
      horas_reais: horasReais,
      labels,
      links,
      comentarios,
    });
    // Na criação, o id vem do onSave: a menção escrita antes do primeiro Salvar também avisa.
    if (tarefaId && pendentesMencao.length) {
      await Promise.all(pendentesMencao.map((p) => notificarMencao("tarefa", tarefaId, p.mencionados, p.texto, p.id)));
      setPendentesMencao([]);
    }
    if (tarefaId && apagados.length) {
      await Promise.all(apagados.map((id) => apagarNotificacoesComentario("tarefa", tarefaId, id)));
      setApagados([]);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Cabeçalho: chip + título editável */}
      <div className="shrink-0 border-b px-4 pt-3 pb-4 md:px-10 md:pt-8 md:pb-5">
        <DialogTitle className="sr-only">
          {readOnly ? "Detalhes da tarefa" : tarefa ? "Editar tarefa" : "Nova tarefa"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Propriedades e descrição à esquerda; atividades à direita.
        </DialogDescription>
        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            <CheckSquare className="h-3 w-3" /> Tarefa
          </span>
          {tarefa?.numero != null && (
            <span className="font-mono text-xs text-muted-foreground/70">#{tarefa.numero}</span>
          )}
        </div>
        <Input
          ref={tituloRef}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Nome da tarefa"
          autoFocus={!readOnly}
          disabled={readOnly}
          aria-label="Nome da tarefa"
          aria-required="true"
          aria-invalid={mostrarErroTitulo}
          aria-describedby={mostrarErroTitulo ? "tarefa-titulo-erro" : undefined}
          className={cn(
            "h-auto rounded-none border-0 border-b bg-transparent px-1 text-2xl font-medium shadow-none focus-visible:ring-0 md:text-2xl",
            mostrarErroTitulo ? "border-destructive" : "border-border"
          )}
        />
        {mostrarErroTitulo && (
          <p id="tarefa-titulo-erro" role="alert" className="mt-1.5 px-1 text-xs text-destructive">
            Dê um nome à tarefa para salvar.
          </p>
        )}
      </div>

      {/* Corpo: principal (redimensionável no desktop, abas no mobile) + atividades */}
      <ResponsiveDetailPanels
        className="min-h-0 flex-1"
        primaryLabel="Detalhes"
        secondaryLabel="Atividades"
        primary={
          <div className="h-full space-y-7 overflow-y-auto px-4 py-4 md:px-8 md:py-6">
            {/* Propriedades em grade 2 colunas */}
            <div className="grid max-w-3xl grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
              <Prop icon={Circle} label="Status">
                <Select
                  value={etapaId ?? undefined}
                  onValueChange={(v) => setEtapaId(v)}
                  disabled={readOnly || etapasOrdenadas.length === 0}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Sem coluna" />
                  </SelectTrigger>
                  <SelectContent>
                    {etapasOrdenadas.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: corDaEtapa(e.cor, e.bucket) }}
                          />
                          {e.nome}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Prop>

              <Prop icon={Flag} label="Prioridade">
                <EscolhaChips
                  ariaLabel="Qual a prioridade?"
                  opcoes={PRIORIDADE_ORDER.map((p) => ({ value: p, label: PRIORIDADE_LABEL[p] }))}
                  value={prioridade}
                  onChange={(v) => setPrioridade(v as Prioridade)}
                  disabled={readOnly}
                />
              </Prop>

              <Prop icon={User} label="Responsáveis">
                <SeletorResponsaveis
                  value={responsaveis}
                  pessoas={pessoas}
                  disabled={readOnly || !podeEscolherResponsavel}
                  onChange={setResponsaveis}
                />
              </Prop>

              <Prop icon={Calendar} label="Prazo">
                <DatePicker value={prazo || undefined} atalhosDePrazo onChange={setPrazo} placeholder="Sem prazo" />
              </Prop>

              <Prop icon={Clock} label="Horário" className="md:col-span-2">
                <div className="md:max-w-xs">
                  <HorarioTarefa
                    inicio={horario.inicio}
                    fim={horario.fim}
                    disabled={readOnly || !prazo}
                    onChange={(inicio, fim) => setHorario({ inicio, fim })}
                  />
                </div>
              </Prop>

              <Prop icon={FolderOpen} label="Projeto" className="md:col-span-2">
                <Select
                  value={projetoId ?? SEM}
                  onValueChange={(v) => {
                    setProjetoId(v === SEM ? null : v);
                    setDisciplinaId(null);
                    if (v === SEM) setRetrabalho(false);
                  }}
                  disabled={readOnly || !!projetoFixoId}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Sem projeto" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SEM}>Sem projeto</SelectItem>
                    {projetos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Prop>

              {projetoId && (
                <>
                  <DisciplinaField
                    projetoId={projetoId}
                    disciplinaId={disciplinaId}
                    setDisciplinaId={setDisciplinaId}
                    readOnly={readOnly}
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={retrabalho}
                      onChange={(e) => setRetrabalho(e.target.checked)}
                      disabled={readOnly}
                    />
                    Correção interna (retrabalho)
                  </label>
                </>
              )}
              {servicosObra && (
                <Prop icon={HardHat} label="Serviço da obra" className="md:col-span-2">
                  <Select
                    value={servicoId ?? SEM}
                    onValueChange={(v) => setServicoId(v === SEM ? null : v)}
                    disabled={readOnly}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Sem serviço" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SEM}>Sem serviço</SelectItem>
                      {servicosObra.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.caminho}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Prop>
              )}

              <Prop icon={Clock} label="Horas est.">
                <HorasMinutosField value={horas} onChange={setHoras} disabled={readOnly} />
              </Prop>

              <Prop icon={Clock} label="Horas reais">
                <HorasMinutosField value={horasReais} onChange={setHorasReais} disabled={readOnly} />
              </Prop>

              <Prop icon={Tag} label="Etiquetas" className="md:col-span-2">
                <LabelsEditor value={labels} onChange={setLabels} readOnly={readOnly} />
              </Prop>
            </div>

            <div className="space-y-1.5 border-t pt-6">
              <Label className="font-semibold">Descrição</Label>
              <Textarea
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                rows={5}
                placeholder="Detalhes, contexto, o que precisa ser feito..."
                disabled={readOnly}
              />
            </div>

            <div className="space-y-1.5 border-t pt-6">
              <Label className="font-semibold">Links (Drive, planilha, referência...)</Label>
              <LinksEditor value={links} onChange={setLinks} readOnly={readOnly} />
            </div>
          </div>
        }
        secondary={
          <div className="flex h-full min-h-0 flex-col bg-muted/10">
            <div className="shrink-0 border-b px-5 py-4">
              <Label className="flex items-center gap-2 font-semibold">
                <MessageSquare size={16} /> Atividades
              </Label>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-4">
              <ComentariosLista
                comentarios={comentarios}
                pessoas={pessoas}
                autorNome={autorNome}
                destacadoId={comentarioDestacado}
                onExcluir={
                  readOnly
                    ? undefined
                    : (id) => {
                        setComentarios((prev) => prev.filter((x) => x.id !== id));
                        setPendentesMencao((prev) => prev.filter((x) => x.id !== id));
                        setApagados((prev) => [...prev, id]);
                      }
                }
              />
            </div>
            {!readOnly && (
              <div className="shrink-0 border-t bg-background/60 p-4">
                <AtividadeComposer pessoas={pessoas} onSubmit={adicionarComentario} />
              </div>
            )}
          </div>
        }
      />

      {/* Rodapé */}
      <DialogFooter className="shrink-0 border-t px-4 py-3 md:px-8">
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
          {readOnly ? "Fechar" : "Cancelar"}
        </Button>
        {!readOnly && (
          <Button variant="brand" onClick={salvar} disabled={!podeSalvar}>
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

export function TarefaDialog({ open, onOpenChange, tarefa, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        forma="painel"
        className="flex h-[92dvh] max-w-[min(92vw,68rem)] flex-col gap-0 overflow-hidden p-0"
      >
        {open && (
          <TarefaFormBody
            key={tarefa?.id ?? `nova-${rest.defaultEtapaId ?? "padrao"}-${rest.defaultPrazo ?? ""}`}
            tarefa={tarefa}
            onOpenChange={onOpenChange}
            {...rest}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
