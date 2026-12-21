import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ResponsiveDetailPanels } from "@/components/ui/responsive-detail-panels";
import { TarefasEditor } from "@/pages/projetos/components/TarefasEditor";
import { DisciplinaResponsaveis } from "@/pages/projetos/components/DisciplinaResponsaveis";
import { FluxoPipelineGraph, type FluxoPipelineStage } from "@/pages/projetos/components/FluxoPipelineGraph";
import { toast } from "sonner";
import type {
  FluxoDisciplinas,
  FluxoDisciplinaTemplate,
  FluxoChecklistItemTemplate,
  FluxoInsert,
} from "@/types/fluxoDisciplinas";
import { duracaoEfetiva, responsaveisEfetivos } from "@/lib/fluxoCascata";
import { colunas } from "./colunas";
import { ArrowUp, ArrowDown, X, GitBranch, ListChecks, Lock } from "lucide-react";

interface FluxoEditorProps {
  /** `null` = fluxo novo. O estado nasce daqui: quem monta usa `key` para trocar de fluxo. */
  fluxo: FluxoDisciplinas | null;
  disciplinas: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  salvando: boolean;
  onSalvar: (payload: FluxoInsert) => void;
  onCancelar: () => void;
}

/** Disciplina do form: `_key` é só de UI (estável ao reordenar), nunca persistida. */
type FluxoDisciplinaForm = FluxoDisciplinaTemplate & { _key: string };

interface FluxoFormState {
  nome: string;
  descricao: string;
  disciplinas: FluxoDisciplinaForm[];
}

const emptyForm: FluxoFormState = { nome: "", descricao: "", disciplinas: [] };

/** Reatribui `ordem` pra ficar contíguo (1..N) a partir das colunas em uso, sem buracos após remoção. */
function renumerarOrdens(disciplinas: FluxoDisciplinaForm[]): FluxoDisciplinaForm[] {
  const mapa = new Map(colunas(disciplinas).map((ordem, i) => [ordem, i + 1]));
  return disciplinas.map((d) => ({ ...d, ordem: mapa.get(d.ordem)! }));
}

function buildPreviewStages(disciplinas: FluxoDisciplinaForm[]): FluxoPipelineStage[] {
  return colunas(disciplinas).map((ordem) => ({
    key: String(ordem),
    titulo: `Etapa ${ordem}`,
    nodes: disciplinas
      .filter((d) => d.ordem === ordem)
      .map((d) => {
        const dias = duracaoEfetiva(d);
        const resp = responsaveisEfetivos(d);
        return {
          key: d._key,
          titulo: d.nome,
          status: "nao_iniciado" as const,
          responsavelNome:
            d.tipo_execucao === "terceirizada"
              ? "Serviço terceirizado"
              : resp.nomes.length
                ? resp.nomes.join(", ")
                : undefined,
          metaLabel: dias ? `${dias} dias úteis` : undefined,
          checklistLabel: d.checklist_padrao?.length ? `${d.checklist_padrao.length} itens` : undefined,
        };
      }),
  }));
}

export function FluxoEditor({ fluxo, disciplinas, pessoas, salvando, onSalvar, onCancelar }: FluxoEditorProps) {
  const [form, setForm] = useState<FluxoFormState>(() =>
    fluxo
      ? {
          nome: fluxo.nome,
          descricao: fluxo.descricao || "",
          disciplinas: fluxo.disciplinas.map((d) => ({ ...d, _key: crypto.randomUUID() })),
        }
      : emptyForm
  );
  const [expandedColunas, setExpandedColunas] = useState<string[]>(() => colunas(form.disciplinas).map(String));

  const handleSave = () => {
    if (!form.nome.trim()) {
      toast.error("Nome do fluxo é obrigatório");
      return;
    }
    if (form.disciplinas.length === 0) {
      toast.error("Adicione pelo menos uma disciplina");
      return;
    }
    onSalvar({
      nome: form.nome.trim(),
      descricao: form.descricao.trim() || undefined,
      disciplinas: form.disciplinas.map(({ _key, ...d }) => d),
    });
  };

  const addDisciplina = (ordem: number, nome: string) => {
    const nova: FluxoDisciplinaForm = { ordem, nome, _key: crypto.randomUUID() };
    setForm((prev) => ({ ...prev, disciplinas: [...prev.disciplinas, nova] }));
    setExpandedColunas((prev) => (prev.includes(String(ordem)) ? prev : [...prev, String(ordem)]));
  };

  const addNovaColuna = (nome: string) => {
    const ordens = colunas(form.disciplinas);
    addDisciplina(ordens.length > 0 ? Math.max(...ordens) + 1 : 1, nome);
  };

  const removeDisciplina = (key: string) => {
    setForm((prev) => ({ ...prev, disciplinas: renumerarOrdens(prev.disciplinas.filter((d) => d._key !== key)) }));
  };

  const moveColuna = (ordem: number, direction: "up" | "down") => {
    setForm((prev) => {
      const ordens = colunas(prev.disciplinas);
      const idx = ordens.indexOf(ordem);
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= ordens.length) return prev;
      const targetOrdem = ordens[targetIdx];
      return {
        ...prev,
        disciplinas: prev.disciplinas.map((d) => {
          if (d.ordem === ordem) return { ...d, ordem: targetOrdem };
          if (d.ordem === targetOrdem) return { ...d, ordem };
          return d;
        }),
      };
    });
  };

  const updateDisciplina = (key: string, patch: Partial<FluxoDisciplinaForm>) => {
    setForm((prev) => ({
      ...prev,
      disciplinas: prev.disciplinas.map((d) => (d._key === key ? { ...d, ...patch } : d)),
    }));
  };

  const updateResponsaveis = (key: string, ids: string[], externa = false) => {
    const nomes = ids.map((id) => pessoas.find((p) => p.id === id)?.nome).filter((n): n is string => !!n);
    updateDisciplina(key, {
      responsaveis_ids: ids,
      responsaveis_nomes: nomes,
      tipo_execucao: externa ? "terceirizada" : "interna",
      prestador_nome: externa ? "Serviço terceirizado" : undefined,
    });
  };

  const updateDuracao = (key: string, raw: string) => {
    const parsed = raw.trim() ? parseInt(raw, 10) : NaN;
    const clean = Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
    updateDisciplina(key, { duracao_dias_uteis: clean });
  };

  const updateChecklist = (key: string, checklist: FluxoChecklistItemTemplate[]) => {
    updateDisciplina(key, { checklist_padrao: checklist });
  };

  const usedNomes = new Set(form.disciplinas.map((d) => d.nome));
  const selecionaveis = disciplinas.filter((d) => !usedNomes.has(d.nome));
  const ordens = colunas(form.disciplinas);
  const previewStages = useMemo(() => buildPreviewStages(form.disciplinas), [form.disciplinas]);

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] min-h-[32rem] flex-col overflow-hidden rounded-xl border bg-card">
      <div className="shrink-0 border-b px-5 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-sm">Nome do Fluxo *</Label>
            <Input
              value={form.nome}
              onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
              placeholder="Ex: Fluxo Residencial"
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm">Descrição</Label>
            <Input
              value={form.descricao}
              onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
              placeholder="Opcional"
              className="h-9"
            />
          </div>
        </div>
      </div>

      <ResponsiveDetailPanels
        className="flex-1 min-h-0"
        primaryLabel="Fluxo"
        secondaryLabel="Prévia"
        primaryDefaultSize={62}
        primaryMinSize={40}
        secondaryDefaultSize={38}
        secondaryMinSize={25}
        primary={
          <div className="h-full overflow-y-auto p-5 space-y-3">
            <Label className="text-sm font-semibold block">
              {ordens.length} etapa{ordens.length !== 1 ? "s" : ""}, {form.disciplinas.length} disciplina
              {form.disciplinas.length !== 1 ? "s" : ""}
            </Label>

            <Accordion type="multiple" value={expandedColunas} onValueChange={setExpandedColunas} className="space-y-3">
              {ordens.map((ordem, ordemIdx) => {
                const discsDaColuna = form.disciplinas.filter((d) => d.ordem === ordem);

                return (
                  <AccordionItem
                    key={ordem}
                    value={String(ordem)}
                    className="rounded-lg border bg-white overflow-hidden"
                  >
                    <div className="flex items-center gap-2 px-3 py-2 bg-muted/30">
                      <AccordionTrigger className="p-0 hover:no-underline shrink-0">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-info-soft text-info-strong text-sm font-bold">
                          {ordem}
                        </span>
                      </AccordionTrigger>
                      <span className="flex-1 text-xs text-muted-foreground">
                        {discsDaColuna.length > 1 ? "Disciplinas em paralelo" : "Disciplina"}
                      </span>
                      <div className="flex gap-0.5 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="w-8 p-0"
                          disabled={ordemIdx === 0}
                          onClick={() => moveColuna(ordem, "up")}
                        >
                          <ArrowUp size={14} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="w-8 p-0"
                          disabled={ordemIdx === ordens.length - 1}
                          onClick={() => moveColuna(ordem, "down")}
                        >
                          <ArrowDown size={14} />
                        </Button>
                      </div>
                    </div>

                    <AccordionContent className="px-3">
                      <div className="space-y-2 pt-1">
                        {discsDaColuna.map((disc) => {
                          const duracaoTravada = (disc.checklist_padrao ?? []).some(
                            (i) => typeof i.duracao_dias_uteis === "number" && i.duracao_dias_uteis > 0
                          );
                          const responsavelTravado = (disc.checklist_padrao ?? []).some(
                            (i) => (i.responsaveis_ids ?? []).length > 0
                          );
                          const efetiva = duracaoEfetiva(disc);
                          const resp = responsaveisEfetivos(disc);

                          return (
                            <div key={disc._key} className="rounded-md border bg-muted/30 p-2.5 space-y-2">
                              <div className="flex items-center gap-2">
                                <Badge variant="secondary" className="text-sm shrink-0">
                                  {disc.nome}
                                </Badge>
                                <div className="flex items-center gap-1.5 rounded-control border bg-white px-2.5 h-8 shrink-0">
                                  <Input
                                    type="number"
                                    min={0}
                                    disabled={duracaoTravada}
                                    value={duracaoTravada ? (efetiva ?? "") : (disc.duracao_dias_uteis ?? "")}
                                    onChange={(e) => updateDuracao(disc._key, e.target.value)}
                                    placeholder="—"
                                    title={duracaoTravada ? "Resolvida pela soma dos dias das tarefas" : undefined}
                                    className="h-6 w-9 border-none p-0 text-xs text-right shadow-none focus-visible:ring-0 disabled:opacity-100"
                                  />
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground whitespace-nowrap">
                                    dias úteis
                                    {duracaoTravada && <Lock className="h-3 w-3" />}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="ml-auto text-muted-foreground hover:text-danger-mid shrink-0"
                                  onClick={() => removeDisciplina(disc._key)}
                                >
                                  <X size={14} />
                                </button>
                              </div>

                              <DisciplinaResponsaveis
                                value={responsavelTravado ? resp.ids : (disc.responsaveis_ids ?? [])}
                                pessoas={pessoas}
                                terceirizada={disc.tipo_execucao === "terceirizada"}
                                disabledPeople={responsavelTravado}
                                onChange={(ids, externa) => updateResponsaveis(disc._key, ids, externa)}
                              />
                              <div className="border-t pt-2">
                                <Label className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                                  <ListChecks className="h-3 w-3" /> Tarefas (responsável e dias úteis por tarefa)
                                </Label>
                                <TarefasEditor
                                  value={disc.checklist_padrao ?? []}
                                  onChange={(next) => updateChecklist(disc._key, next)}
                                  pessoas={pessoas}
                                />
                              </div>
                            </div>
                          );
                        })}

                        {selecionaveis.length > 0 && (
                          <Select onValueChange={(val) => addDisciplina(ordem, val)} value="">
                            <SelectTrigger className="h-9 text-sm">
                              <SelectValue placeholder="+ disciplina em paralelo aqui" />
                            </SelectTrigger>
                            <SelectContent>
                              {selecionaveis.map((d) => (
                                <SelectItem key={d.id} value={d.nome} className="text-sm">
                                  {d.nome}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>

            {selecionaveis.length > 0 && (
              <Select onValueChange={(val) => addNovaColuna(val)} value="">
                <SelectTrigger className="h-9 text-sm w-full border-dashed">
                  <SelectValue placeholder="+ próxima etapa" />
                </SelectTrigger>
                <SelectContent>
                  {selecionaveis.map((d) => (
                    <SelectItem key={d.id} value={d.nome} className="text-sm">
                      {d.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        }
        secondary={
          <div className="flex h-full flex-col bg-muted/20">
            <div className="shrink-0 border-b px-4 py-3">
              <Label className="text-xs font-semibold text-muted-foreground">Prévia ao vivo</Label>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-4">
              {previewStages.length === 0 || form.disciplinas.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground px-6">
                  <GitBranch className="h-8 w-8 opacity-30" />
                  <p className="text-xs max-w-[200px]">Adicione disciplinas para ver o fluxo montado aqui</p>
                </div>
              ) : (
                <FluxoPipelineGraph stages={previewStages} />
              )}
            </div>
          </div>
        }
      />

      <div className="shrink-0 border-t px-5 py-3 flex items-center justify-end gap-2">
        <Button variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button onClick={handleSave} variant="brand" loading={salvando}>
          {fluxo ? "Salvar alterações" : "Criar fluxo"}
        </Button>
      </div>
    </div>
  );
}
