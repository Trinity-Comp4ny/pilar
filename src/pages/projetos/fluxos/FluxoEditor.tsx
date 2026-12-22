import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDetailPanels } from "@/components/ui/responsive-detail-panels";
import { FluxoPipelineGraph, type FluxoPipelineStage } from "@/pages/projetos/components/FluxoPipelineGraph";
import { toast } from "sonner";
import type { FluxoDisciplinas, FluxoDisciplinaTemplate, FluxoInsert } from "@/types/fluxoDisciplinas";
import { duracaoEfetiva, responsaveisEfetivos } from "@/lib/fluxoCascata";
import { CampoCriavel } from "@/components/forms/CampoCriavel";
import { useCadastroRapido } from "@/hooks/useCadastroRapido";
import { normalizar } from "@/lib/ajudaBusca";
import { cn } from "@/lib/utils";
import { colocarDepoisDe, colunas, depoisDe, moverEtapa, prazoPrevisto, renumerar } from "./colunas";
import { GRADE_DO_FLUXO, LinhaDoFluxo } from "./LinhaDoFluxo";
import { GitBranch } from "lucide-react";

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
export type FluxoDisciplinaForm = FluxoDisciplinaTemplate & { _key: string };

interface FluxoFormState {
  nome: string;
  descricao: string;
  disciplinas: FluxoDisciplinaForm[];
}

const emptyForm: FluxoFormState = { nome: "", descricao: "", disciplinas: [] };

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
  const criarDisciplina = useCadastroRapido("disciplina");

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

  const mudarDisciplinas = (mudar: (atuais: FluxoDisciplinaForm[]) => FluxoDisciplinaForm[]) =>
    setForm((prev) => ({ ...prev, disciplinas: mudar(prev.disciplinas) }));

  /** Entra no fim, depois de tudo. "Depois de" muda isso na própria linha. */
  const adicionar = (nome: string) =>
    mudarDisciplinas((atuais) => [
      ...atuais,
      { ordem: (colunas(atuais).at(-1) ?? 0) + 1, nome, _key: crypto.randomUUID() },
    ]);

  const updateDisciplina = (key: string, patch: Partial<FluxoDisciplinaForm>) => {
    mudarDisciplinas((atuais) => atuais.map((d) => (d._key === key ? { ...d, ...patch } : d)));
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

  const usedNomes = new Set(form.disciplinas.map((d) => d.nome));
  const selecionaveis = disciplinas.filter((d) => !usedNomes.has(d.nome));
  const ordens = colunas(form.disciplinas);
  const prazo = prazoPrevisto(form.disciplinas);
  const linhas = form.disciplinas
    .map((disciplina, indice) => ({ disciplina, indice }))
    .sort((a, b) => a.disciplina.ordem - b.disciplina.ordem);
  const previewStages = useMemo(() => buildPreviewStages(form.disciplinas), [form.disciplinas]);

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] min-h-[32rem] flex-col overflow-hidden rounded-xl border bg-card">
      <div className="shrink-0 border-b px-5 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="fluxo-nome">Nome do fluxo</Label>
            <Input
              id="fluxo-nome"
              value={form.nome}
              onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
              placeholder="Ex: Fluxo Residencial"
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fluxo-descricao">Descrição</Label>
            <Input
              id="fluxo-descricao"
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
          <div className="h-full space-y-3 overflow-y-auto p-4 md:p-5">
            {form.disciplinas.length > 0 && (
              <>
                <p className="text-sm text-muted-foreground">
                  {[
                    `${form.disciplinas.length} ${form.disciplinas.length === 1 ? "disciplina" : "disciplinas"}`,
                    prazo ? `${prazo} dias úteis no caminho mais longo` : "Informe a duração para ver o prazo",
                  ].join(" · ")}
                </p>
                <div>
                  <div
                    aria-hidden
                    className={cn("hidden border-b px-1 pb-2 text-xs text-muted-foreground lg:grid", GRADE_DO_FLUXO)}
                  >
                    <span>Disciplina</span>
                    <span>Depois de</span>
                    <span>Duração</span>
                    <span>Quem faz</span>
                  </div>
                  <ul className="divide-y">
                    {linhas.map(({ disciplina: d, indice }) => (
                      <LinhaDoFluxo
                        key={d._key}
                        disciplina={d}
                        dependencia={depoisDe(form.disciplinas, indice)}
                        pessoas={pessoas}
                        primeira={d.ordem === ordens[0]}
                        ultima={d.ordem === ordens.at(-1)}
                        onDepoisDe={(valor) => mudarDisciplinas((atuais) => colocarDepoisDe(atuais, indice, valor))}
                        onDuracao={(texto) => updateDuracao(d._key, texto)}
                        onResponsaveis={(ids, externa) => updateResponsaveis(d._key, ids, externa)}
                        onTarefas={(tarefas) => updateDisciplina(d._key, { checklist_padrao: tarefas })}
                        onMover={(passo) => mudarDisciplinas((atuais) => moverEtapa(atuais, d.ordem, passo))}
                        onTirar={() => mudarDisciplinas((atuais) => renumerar(atuais.filter((x) => x._key !== d._key)))}
                      />
                    ))}
                  </ul>
                </div>
              </>
            )}
            <CampoCriavel
              value=""
              onChange={adicionar}
              opcoes={selecionaveis.map((d) => ({ id: d.nome, nome: d.nome }))}
              ariaLabel="Adicionar disciplina ao fluxo"
              comoNovo="disciplina nova"
              placeholder="Adicionar disciplina"
              criar={
                criarDisciplina &&
                (async (nome) => {
                  if ([...usedNomes].some((n) => normalizar(n) === normalizar(nome)))
                    throw new Error("Esta disciplina já está no fluxo.");
                  await criarDisciplina(nome);
                  return nome;
                })
              }
              className="border-dashed"
            />
          </div>
        }
        secondary={
          <div className="flex h-full flex-col bg-muted/20">
            <div className="shrink-0 border-b px-4 py-3">
              <Label className="font-semibold text-muted-foreground">Prévia ao vivo</Label>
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
