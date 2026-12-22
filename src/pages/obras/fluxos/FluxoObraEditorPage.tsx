import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PilarPage } from "@/components/PilarPage";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { usePermissions } from "@/hooks/usePermissions";
import { SincronizarObrasDialog } from "@/pages/obras/components/SincronizarObrasDialog";
import { useFluxosObra, useSalvarFluxoObra, type FluxoObra } from "@/pages/obras/hooks/useFluxosObra";
import { useFornecedoresLite } from "@/pages/obras/hooks/useFornecedoresLite";
import {
  achatarEstrutura,
  agruparLinhas,
  DURACAO_PADRAO_DIAS,
  duracaoTotalDias,
  planoDoFluxo,
  type EstruturaFluxo,
  type LinhaFluxo,
} from "@/pages/obras/lib/fluxoObra";

const LISTA = "/obras/fluxos";
const SEM_PRESTADOR = "__nenhum__";
const linhaVazia = (base?: LinhaFluxo): LinhaFluxo => ({
  fase: base?.fase ?? "",
  etapa: base?.etapa ?? "",
  servico: "",
  duracao_dias: DURACAO_PADRAO_DIAS,
  fornecedor_id: null,
  paralelo: false,
  tarefas: "",
});

/** Uma linha por serviço, com o caminho (fase e etapa), duração, prestador e tarefas. */
function Editor({
  fluxo,
  onSair,
  onAtualizado,
}: {
  /** null = fluxo novo. */
  fluxo: FluxoObra | null;
  onSair: () => void;
  /** Mudança salva num fluxo que já existia: é aí que se oferece atualizar as obras. */
  onAtualizado: (f: { id: string; nome: string; estrutura: EstruturaFluxo }) => void;
}) {
  const salvar = useSalvarFluxoObra();
  const { data: fornecedores = [] } = useFornecedoresLite();
  const [nome, setNome] = useState(fluxo?.nome ?? "");
  const [descricao, setDescricao] = useState(fluxo?.descricao ?? "");
  const [linhas, setLinhas] = useState<LinhaFluxo[]>(() =>
    fluxo ? achatarEstrutura(fluxo.estrutura) : [linhaVazia()]
  );

  const editar = (i: number, campos: Partial<LinhaFluxo>) =>
    setLinhas((atual) => atual.map((l, j) => (j === i ? { ...l, ...campos } : l)));
  const estrutura = agruparLinhas(linhas);
  const plano = planoDoFluxo(estrutura, "2026-01-01");

  const confirmar = async () => {
    if (!nome.trim() || plano.erro) return;
    try {
      await salvar.mutateAsync({ id: fluxo?.id, nome, descricao, estrutura });
      toast.success(fluxo ? "Fluxo atualizado" : "Fluxo criado");
      if (fluxo) onAtualizado({ id: fluxo.id, nome: nome.trim(), estrutura });
      else onSair();
    } catch (e) {
      toast.error("Não foi possível salvar", { description: e instanceof Error ? e.message : "Tente de novo." });
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void confirmar();
      }}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="fo-nome">Nome</Label>
            <Input id="fo-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Residencial" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fo-desc">Descrição (opcional)</Label>
            <Input id="fo-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          Cada linha é um serviço. Serviços seguidos da mesma fase e etapa ficam juntos.
        </p>
        <ul className="space-y-3">
          {linhas.map((l, i) => (
            <li key={i} className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  value={l.fase}
                  onChange={(e) => editar(i, { fase: e.target.value })}
                  placeholder="Fase (ex.: Estrutura)"
                  aria-label={`Fase da linha ${i + 1}`}
                />
                <Input
                  value={l.etapa}
                  onChange={(e) => editar(i, { etapa: e.target.value })}
                  placeholder="Etapa (ex.: Fundação)"
                  aria-label={`Etapa da linha ${i + 1}`}
                />
                <Input
                  value={l.servico}
                  onChange={(e) => editar(i, { servico: e.target.value })}
                  placeholder="Serviço (ex.: Sapatas)"
                  aria-label={`Serviço da linha ${i + 1}`}
                />
              </div>
              <div className="grid items-center gap-2 sm:grid-cols-[112px_1fr_auto_auto]">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Input
                    type="number"
                    min={1}
                    value={l.duracao_dias}
                    onChange={(e) => editar(i, { duracao_dias: Number(e.target.value) })}
                    aria-label={`Duração em dias da linha ${i + 1}`}
                  />
                  dias
                </div>
                <Select
                  value={l.fornecedor_id ?? SEM_PRESTADOR}
                  onValueChange={(v) => editar(i, { fornecedor_id: v === SEM_PRESTADOR ? null : v })}
                >
                  <SelectTrigger aria-label={`Prestador da linha ${i + 1}`}>
                    <SelectValue placeholder="Prestador padrão" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SEM_PRESTADOR}>Sem prestador</SelectItem>
                    {fornecedores.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch checked={l.paralelo} onCheckedChange={(v) => editar(i, { paralelo: v })} />
                  Junto do anterior
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setLinhas((atual) => (atual.length > 1 ? atual.filter((_, j) => j !== i) : atual))}
                  aria-label={`Remover a linha ${i + 1}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Input
                value={l.tarefas}
                onChange={(e) => editar(i, { tarefas: e.target.value })}
                placeholder="Tarefas, separadas por ponto e vírgula (opcional)"
                aria-label={`Tarefas da linha ${i + 1}`}
              />
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLinhas((atual) => [...atual, linhaVazia(atual[atual.length - 1])])}
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Adicionar serviço
          </Button>
          <p className="text-xs text-muted-foreground">
            {plano.erro ? "Preencha fase, etapa e serviço." : `${duracaoTotalDias(plano)} dias no total.`}
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onSair}>
            Cancelar
          </Button>
          <Button type="submit" variant="brand" loading={salvar.isPending} disabled={!nome.trim() || !!plano.erro}>
            Salvar fluxo
          </Button>
        </div>
      </div>
    </form>
  );
}

export default function FluxoObraEditorPage() {
  const { fluxoId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { data: fluxos = [], isLoading } = useFluxosObra();
  const [sincronizar, setSincronizar] = useState<{ id: string; nome: string; estrutura: EstruturaFluxo } | null>(null);
  const novo = fluxoId === "novo";
  const fluxo = fluxos.find((f) => f.id === fluxoId) ?? null;
  const sair = () => navigate(LISTA);

  if (!can("obras", "edit") || (!novo && !isLoading && !fluxo)) return <Navigate to={LISTA} replace />;

  return (
    <PilarPage
      title={novo ? "Novo fluxo de obra" : (fluxo?.nome ?? "Fluxo")}
      breadcrumbs={[{ label: "Fluxos", to: LISTA }]}
    >
      {!novo && !fluxo ? (
        <Esqueleto forma="formulario" label="Carregando fluxo" />
      ) : (
        <Editor key={fluxo?.id ?? "novo"} fluxo={fluxo} onSair={sair} onAtualizado={setSincronizar} />
      )}
      <SincronizarObrasDialog
        fluxo={sincronizar}
        onOpenChange={(v) => {
          if (v) return;
          setSincronizar(null);
          sair();
        }}
      />
    </PilarPage>
  );
}
