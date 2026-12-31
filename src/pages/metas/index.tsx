import { useMemo, useState } from "react";
import { Plus, Target } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { FilterBar, FilterClear, FilterSelect } from "@/components/filters/FilterBar";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PilarPage } from "@/components/PilarPage";
import { METAS_PROGRESSO_KEY, useMetasProgresso } from "@/hooks/useMetas";
import { usePageTitle } from "@/hooks/usePageTitle";
import { supabase } from "@/integrations/supabase/client";
import { STATUS_LABEL, montarMetaView, type MetaRow } from "@/lib/metas";
import { fetchPessoasLookup } from "@/lib/supabaseQueries";
import { MetaCard } from "./components/MetaCard";
import { MetaFormDialog } from "./components/MetaFormDialog";

const TODAS = "todas";
const EMPRESA = "empresa";

const OPCOES_SITUACAO = [
  { value: TODAS, label: "Todas" },
  ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
];

export default function MetasPage() {
  usePageTitle("Metas");
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editando, setEditando] = useState<MetaRow | null>(null);
  const [excluindo, setExcluindo] = useState<MetaRow | null>(null);
  const [escopo, setEscopo] = useState(TODAS);
  const [situacao, setSituacao] = useState(TODAS);

  const {
    data: metas,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["metas-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("metas")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MetaRow[];
    },
  });
  const { data: pessoas } = useQuery({ queryKey: ["pessoas-list"], queryFn: fetchPessoasLookup });
  // O valor de meta com indicador vem do banco, calculado para o período corrente.
  const { data: progresso, isError: progressoComErro } = useMetasProgresso();

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("metas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["metas-all"] });
      queryClient.invalidateQueries({ queryKey: ["metas"] });
      queryClient.invalidateQueries({ queryKey: METAS_PROGRESSO_KEY });
      setExcluindo(null);
      toast.success("Meta excluída");
    },
    onError: () => {
      toast.error("Não foi possível excluir a meta", { description: "Tente novamente em instantes." });
    },
  });

  // Metas da empresa primeiro, depois por pessoa.
  const itens = useMemo(() => {
    const hoje = new Date();
    const nomes = new Map((pessoas ?? []).map((p) => [p.id, p.nome]));
    return (metas ?? [])
      .map((m) => ({
        view: montarMetaView(m, progresso?.get(m.id), hoje),
        escopo: m.pessoa_id ?? EMPRESA,
        pessoa: m.pessoa_id ? (nomes.get(m.pessoa_id) ?? "Pessoa removida") : null,
      }))
      .sort((a, b) => (a.pessoa ?? "").localeCompare(b.pessoa ?? "", "pt-BR"));
  }, [metas, pessoas, progresso]);

  const opcoesEscopo = [
    { value: TODAS, label: "Todos" },
    ...new Map(itens.map((i) => [i.escopo, { value: i.escopo, label: i.pessoa ?? "Empresa" }])).values(),
  ];

  const visiveis = itens.filter(
    (i) => (escopo === TODAS || i.escopo === escopo) && (situacao === TODAS || i.view.status === situacao)
  );

  const abrirForm = (meta: MetaRow | null) => {
    setEditando(meta);
    setFormOpen(true);
  };
  const limparFiltros = () => {
    setEscopo(TODAS);
    setSituacao(TODAS);
  };

  const conteudo = () => {
    if (isLoading) return <Esqueleto forma="cards" label="Carregando as metas" />;
    if (isError) {
      return (
        <EmptyState
          icon={Target}
          title="Não foi possível carregar as metas"
          description="Verifique sua conexão e tente de novo."
          action={{ label: "Tentar de novo", onClick: () => void refetch(), variant: "outline" }}
        />
      );
    }
    if (itens.length === 0) {
      return (
        <EmptyState
          icon={Target}
          title="Nenhuma meta cadastrada"
          description="Crie a primeira meta: escolha o que medir, para quem e em que período."
          action={{ label: "Nova meta", onClick: () => abrirForm(null), variant: "brand" }}
        />
      );
    }
    if (visiveis.length === 0) return <EmptyState compact title="Nenhuma meta com esses filtros." />;
    return (
      <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Metas">
        {visiveis.map(({ view, pessoa }) => (
          <li key={view.meta.id} className="min-w-0">
            <MetaCard
              view={view}
              pessoa={pessoa}
              onEdit={() => abrirForm(view.meta)}
              onDelete={() => setExcluindo(view.meta)}
            />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <PilarPage
      title="Metas"
      primaryAction={{ label: "Nova meta", icon: Plus, onClick: () => abrirForm(null) }}
      toolbar={
        itens.length > 1 && (
          <FilterBar>
            <FilterSelect
              label="Para quem"
              value={escopo}
              onChange={setEscopo}
              options={opcoesEscopo}
              emptyValue={TODAS}
            />
            <FilterSelect
              label="Situação"
              value={situacao}
              onChange={setSituacao}
              options={OPCOES_SITUACAO}
              emptyValue={TODAS}
            />
            <FilterClear count={Number(escopo !== TODAS) + Number(situacao !== TODAS)} onClick={limparFiltros} />
          </FilterBar>
        )
      }
    >
      <div className="space-y-4">
        {progressoComErro && itens.length > 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            Não foi possível calcular o progresso agora: mostrando o último valor salvo.
          </p>
        )}
        {conteudo()}
      </div>

      <MetaFormDialog open={formOpen} onOpenChange={setFormOpen} meta={editando} />

      <ConfirmDialog
        open={!!excluindo}
        onOpenChange={(o) => !o && setExcluindo(null)}
        onConfirm={() => excluindo && excluir.mutate(excluindo.id)}
        title="Excluir meta?"
        itemName={excluindo?.nome}
        description="Esta ação não pode ser desfeita."
        confirmText="Excluir"
        loading={excluir.isPending}
      />
    </PilarPage>
  );
}
