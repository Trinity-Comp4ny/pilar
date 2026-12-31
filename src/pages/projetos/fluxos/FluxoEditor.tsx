import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DesenhoDoFluxo } from "./DesenhoDoFluxo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import type { FluxoDisciplinas, FluxoDisciplinaTemplate, FluxoInsert } from "@/types/fluxoDisciplinas";
import { CampoCriavel } from "@/components/forms/CampoCriavel";
import { useCadastroRapido } from "@/hooks/useCadastroRapido";
import { normalizar } from "@/lib/ajudaBusca";
import { colocarDepoisDe, colunas, depoisDe, moverEtapa, moverEtapaPara, prazoPrevisto, renumerar } from "./colunas";
import { LinhaDoFluxo } from "./LinhaDoFluxo";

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
  const [aberta, setAberta] = useState<string | null>(null);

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
  const indiceAberto = form.disciplinas.findIndex((d) => d._key === aberta);

  const adicionarDisciplina = (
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
      className="border-dashed bg-card"
    />
  );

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

      {form.disciplinas.length > 0 && (
        <div className="flex shrink-0 flex-col gap-2 border-b px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {[
              `${form.disciplinas.length} ${form.disciplinas.length === 1 ? "disciplina" : "disciplinas"}`,
              prazo ? `${prazo} dias úteis no caminho mais longo` : "Informe a duração para ver o prazo",
            ].join(" · ")}
          </p>
          <div className="sm:w-64">{adicionarDisciplina}</div>
        </div>
      )}

      <div
        className="flex min-h-0 flex-1 flex-col overflow-auto bg-muted/20 p-4 md:cursor-grab md:active:cursor-grabbing"
        onPointerMove={(e) => {
          // Arrastar o fundo com o mouse move o desenho; no toque a rolagem já é do navegador.
          const naAlca = (e.target as HTMLElement).closest?.("[data-rfd-drag-handle-draggable-id]");
          if (e.pointerType === "mouse" && e.buttons === 1 && !naAlca)
            e.currentTarget.scrollBy(-e.movementX, -e.movementY);
        }}
      >
        <DesenhoDoFluxo
          disciplinas={form.disciplinas}
          onAbrir={setAberta}
          onMoverEtapa={(de, para) => mudarDisciplinas((atuais) => moverEtapaPara(atuais, de, para))}
          vazio={adicionarDisciplina}
        />
      </div>

      <Dialog open={indiceAberto >= 0} onOpenChange={(o) => !o && setAberta(null)}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          {indiceAberto >= 0 &&
            (() => {
              const d = form.disciplinas[indiceAberto];
              return (
                <>
                  <DialogHeader>
                    <DialogTitle>Editar etapa</DialogTitle>
                  </DialogHeader>
                  <ul>
                    <LinhaDoFluxo
                      key={d._key}
                      disciplina={d}
                      dependencia={depoisDe(form.disciplinas, indiceAberto)}
                      pessoas={pessoas}
                      primeira={d.ordem === ordens[0]}
                      ultima={d.ordem === ordens.at(-1)}
                      onDepoisDe={(valor) => mudarDisciplinas((atuais) => colocarDepoisDe(atuais, indiceAberto, valor))}
                      onDuracao={(texto) => updateDuracao(d._key, texto)}
                      onResponsaveis={(ids, externa) => updateResponsaveis(d._key, ids, externa)}
                      onTarefas={(tarefas) => updateDisciplina(d._key, { checklist_padrao: tarefas })}
                      onMover={(passo) => mudarDisciplinas((atuais) => moverEtapa(atuais, d.ordem, passo))}
                      onTirar={() => {
                        setAberta(null);
                        mudarDisciplinas((atuais) => renumerar(atuais.filter((x) => x._key !== d._key)));
                      }}
                    />
                  </ul>
                  <Button variant="brand" onClick={() => setAberta(null)}>
                    Pronto
                  </Button>
                </>
              );
            })()}
        </DialogContent>
      </Dialog>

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
