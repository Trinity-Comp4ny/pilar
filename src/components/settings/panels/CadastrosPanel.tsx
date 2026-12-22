import { useState } from "react";
import { Combine, Pause, Pencil, Play, Plus, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { FormDialog } from "@/components/FormDialog";
import { SectionTabs } from "@/components/SectionTabs";
import { PontoStatus } from "@/components/StatusBadge";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { RowActions } from "@/components/data/RowActions";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCadastroRapido } from "@/hooks/useCadastroRapido";
import { normalizar } from "@/lib/ajudaBusca";
import { cadastrosParecidos } from "@/lib/cadastrosParecidos";
import { getSafeErrorMessage } from "@/lib/safeError";
import {
  useCadastrosFinanceiros,
  useMudarCadastro,
  type CadastroFinanceiro,
  type TabelaCadastro,
} from "../useCadastrosFinanceiros";

type Tipo = "Receita" | "Despesa";
type Aberto = { acao: "editar" | "juntar" | "excluir"; item: CadastroFinanceiro } | null;

const TEXTO = {
  categorias_financeiras: { um: "categoria", outra: "outra categoria", sem: "sem categoria" },
  centros_custo: { um: "centro de custo", outra: "outro centro de custo", sem: "sem centro de custo" },
} as const;

const lancamentos = (n: number) => `${n} ${n === 1 ? "lançamento" : "lançamentos"}`;

/** No cartão do celular a coluna de uso não aparece: o número vai na linha de baixo. */
function UsosNoCelular({ usos }: { usos: number }) {
  return <span className="ml-1.5 text-sm tabular-nums text-ink-soft md:hidden">· {lancamentos(usos)}</span>;
}

/** Cadastros de apoio do financeiro num lugar só: uso, nome, junção e exclusão (SPEC 197). */
export function CadastrosPanel() {
  const [tabela, setTabela] = useState<TabelaCadastro>("categorias_financeiras");
  const categorias = useCadastrosFinanceiros("categorias_financeiras");
  const centros = useCadastrosFinanceiros("centros_custo");

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Para criar, basta digitar o nome novo no próprio campo do lançamento. Aqui você renomeia, junta e exclui.
      </p>
      <SectionTabs
        ariaLabel="Tipo de cadastro"
        className="px-0 md:px-0"
        value={tabela}
        onValueChange={(v) => setTabela(v as TabelaCadastro)}
        tabs={[
          { id: "categorias_financeiras", label: "Categorias", badge: categorias.data?.length },
          { id: "centros_custo", label: "Centros de custo", badge: centros.data?.length },
        ]}
      />
      <Lista key={tabela} tabela={tabela} query={tabela === "centros_custo" ? centros : categorias} />
    </div>
  );
}

function Lista({ tabela, query }: { tabela: TabelaCadastro; query: ReturnType<typeof useCadastrosFinanceiros> }) {
  const ehCategoria = tabela === "categorias_financeiras";
  const texto = TEXTO[tabela];
  const [filtro, setFiltro] = useState("todas");
  const [aberto, setAberto] = useState<Aberto>(null);
  const mudar = useMudarCadastro(tabela);
  const todos = query.data ?? [];
  const parecidos = cadastrosParecidos(todos);
  const visiveis = filtro === "todas" ? todos : todos.filter((c) => c.tipo === filtro);
  const fechar = () => setAberto(null);

  const colunas: ColumnDef<CadastroFinanceiro>[] = [
    {
      key: "nome",
      header: "Nome",
      mobile: "title",
      getSortValue: (c) => c.nome,
      cell: (c) => (
        <span className={c.ativo ? "font-medium text-ink" : "text-muted-foreground"}>
          {c.codigo && <span className="mr-1.5 text-muted-foreground">{c.codigo}</span>}
          {c.nome}
        </span>
      ),
    },
    ehCategoria
      ? {
          key: "tipo",
          header: "Tipo",
          mobile: "subtitle",
          getSortValue: (c) => c.tipo ?? "",
          cell: (c) => (
            <span className="text-sm text-ink-soft">
              {c.tipo}
              <UsosNoCelular usos={c.usos} />
            </span>
          ),
        }
      : {
          key: "situacao",
          header: "Situação",
          mobile: "subtitle",
          getSortValue: (c) => (c.ativo ? 0 : 1),
          cell: (c) => (
            <span className="inline-flex items-center">
              <PontoStatus tom={c.ativo ? "positive" : "neutral"}>{c.ativo ? "Em uso" : "Pausado"}</PontoStatus>
              <UsosNoCelular usos={c.usos} />
            </span>
          ),
        },
    {
      key: "usos",
      header: "Lançamentos",
      align: "end",
      getSortValue: (c) => c.usos,
      cell: (c) => <span className="tabular-nums">{c.usos}</span>,
    },
    {
      key: "acoes",
      header: <span className="sr-only">Ações</span>,
      align: "end",
      mobile: "trailing",
      cell: (c) => (
        <RowActions
          label={c.nome}
          actions={[
            { label: "Renomear", icon: Pencil, onClick: () => setAberto({ acao: "editar", item: c }) },
            {
              label: `Juntar com ${texto.outra}`,
              icon: Combine,
              onClick: () => setAberto({ acao: "juntar", item: c }),
              hidden: destinos(todos, c).length === 0,
            },
            {
              label: c.ativo ? "Pausar" : "Voltar a usar",
              icon: c.ativo ? Pause : Play,
              onClick: () => mudar.mutate({ acao: "ativar", id: c.id, ativo: !c.ativo }),
              hidden: ehCategoria,
            },
            {
              label: "Excluir",
              icon: Trash2,
              destructive: true,
              onClick: () => setAberto({ acao: "excluir", item: c }),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {ehCategoria && (
        <EscolhaChips
          ariaLabel="Mostrar"
          value={filtro}
          onChange={setFiltro}
          opcoes={[
            { value: "todas", label: "Todas" },
            { value: "Receita", label: "Receita" },
            { value: "Despesa", label: "Despesa" },
          ]}
        />
      )}
      {parecidos.slice(0, 3).map(({ de, para }) => (
        <div
          key={de.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm"
        >
          <span className="min-w-0 flex-1">
            "{de.nome}" e "{para.nome}" parecem o mesmo cadastro.
          </span>
          <Button size="sm" variant="outline" onClick={() => setAberto({ acao: "juntar", item: de })}>
            Juntar
          </Button>
        </div>
      ))}
      <DataTable
        columns={colunas}
        data={{ rows: visiveis, isPending: query.isPending, error: query.error }}
        rowKey={(c) => c.id}
        density="compact"
        loadingLabel="Buscando cadastros"
        emptyState={
          <EmptyState icon={Tags} title="Nada cadastrado" description={`Adicione o primeiro nome aqui embaixo.`} />
        }
      />
      <Adicionar tabela={tabela} existentes={todos} tipoInicial={filtro === "Receita" ? "Receita" : "Despesa"} />

      {aberto?.acao === "editar" && (
        <Editar
          item={aberto.item}
          comCodigo={!ehCategoria}
          existentes={todos}
          isPending={mudar.isPending}
          onClose={fechar}
          onSalvar={(nome, codigo) =>
            mudar.mutate({ acao: "editar", id: aberto.item.id, nome, codigo }, { onSuccess: fechar })
          }
        />
      )}
      {(aberto?.acao === "juntar" || (aberto?.acao === "excluir" && aberto.item.usos > 0)) && (
        <Mover
          item={aberto.item}
          excluindo={aberto.acao === "excluir"}
          texto={texto}
          opcoes={destinos(todos, aberto.item)}
          sugerido={parecidos.find((p) => p.de.id === aberto.item.id)?.para.id}
          isPending={mudar.isPending}
          onClose={fechar}
          onMover={(para) =>
            mudar.mutate(
              para ? { acao: "juntar", id: aberto.item.id, para } : { acao: "excluir", id: aberto.item.id },
              { onSuccess: fechar }
            )
          }
        />
      )}
      <ConfirmDialog
        open={aberto?.acao === "excluir" && aberto.item.usos === 0}
        onOpenChange={(v) => !v && fechar()}
        title={`Excluir ${texto.um}`}
        itemName={aberto?.item.nome}
        description="Nenhum lançamento usa este cadastro."
        confirmText="Excluir"
        variant="destructive"
        loading={mudar.isPending}
        onConfirm={() => aberto && mudar.mutate({ acao: "excluir", id: aberto.item.id }, { onSuccess: fechar })}
      />
    </div>
  );
}

/** Quem pode receber os lançamentos: outro cadastro do mesmo tipo e em uso. */
const destinos = (todos: CadastroFinanceiro[], item: CadastroFinanceiro) =>
  todos.filter((c) => c.id !== item.id && c.tipo === item.tipo && c.ativo);

function repetido(existentes: CadastroFinanceiro[], nome: string, tipo?: Tipo, menos?: string) {
  const alvo = normalizar(nome.trim());
  return existentes.some((c) => c.id !== menos && c.tipo === tipo && normalizar(c.nome.trim()) === alvo);
}

function Adicionar({
  tabela,
  existentes,
  tipoInicial,
}: {
  tabela: TabelaCadastro;
  existentes: CadastroFinanceiro[];
  tipoInicial: Tipo;
}) {
  const ehCategoria = tabela === "categorias_financeiras";
  const [nome, setNome] = useState("");
  const [escolhido, setTipo] = useState<Tipo | null>(null);
  const [salvando, setSalvando] = useState(false);
  const tipo = escolhido ?? tipoInicial;
  const criarCategoria = useCadastroRapido(tipo === "Receita" ? "categoria_receita" : "categoria_despesa");
  const criarCentro = useCadastroRapido("centro_custo");
  const criar = ehCategoria ? criarCategoria : criarCentro;
  if (!criar) return null;

  const enviar = async () => {
    const limpo = nome.trim();
    if (repetido(existentes, limpo, ehCategoria ? tipo : undefined)) {
      toast.error(`Já existe ${ehCategoria ? "uma categoria" : "um centro de custo"} com esse nome`);
      return;
    }
    setSalvando(true);
    try {
      await criar(limpo);
      setNome("");
    } catch (e) {
      toast.error("Não foi possível adicionar", {
        description: getSafeErrorMessage(e, "Tente de novo em instantes."),
      });
    } finally {
      setSalvando(false);
    }
  };

  const rotulo = ehCategoria ? "Nova categoria" : "Novo centro de custo";
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      <Input
        aria-label={rotulo}
        placeholder={rotulo}
        value={nome}
        maxLength={120}
        onChange={(e) => setNome(e.target.value)}
        className="h-9 min-w-48 flex-1"
      />
      {ehCategoria && (
        <EscolhaChips
          ariaLabel="Tipo da nova categoria"
          value={tipo}
          onChange={(v) => setTipo(v as Tipo)}
          opcoes={[
            { value: "Despesa", label: "Despesa" },
            { value: "Receita", label: "Receita" },
          ]}
        />
      )}
      <Button type="submit" variant="outline" disabled={!nome.trim()} loading={salvando}>
        <Plus className="h-4 w-4" /> Adicionar
      </Button>
    </form>
  );
}

function Editar({
  item,
  comCodigo,
  existentes,
  isPending,
  onClose,
  onSalvar,
}: {
  item: CadastroFinanceiro;
  comCodigo: boolean;
  existentes: CadastroFinanceiro[];
  isPending: boolean;
  onClose: () => void;
  onSalvar: (nome: string, codigo: string) => void;
}) {
  const [nome, setNome] = useState(item.nome);
  const [codigo, setCodigo] = useState(item.codigo ?? "");
  const jaTem = repetido(existentes, nome, item.tipo, item.id);
  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      zClassName="z-70"
      size="sm"
      title="Renomear"
      description="O nome novo vale também para os lançamentos que já usam este cadastro."
      onSubmit={() => onSalvar(nome.trim(), codigo.trim())}
      isPending={isPending}
      submitDisabled={!nome.trim() || jaTem}
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="cadastro-nome">Nome</Label>
          <Input id="cadastro-nome" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />
          {jaTem && <p className="text-xs text-destructive">Já existe um cadastro com esse nome.</p>}
        </div>
        {comCodigo && (
          <div className="space-y-1.5">
            <Label htmlFor="cadastro-codigo">Código (opcional)</Label>
            <Input id="cadastro-codigo" value={codigo} maxLength={20} onChange={(e) => setCodigo(e.target.value)} />
          </div>
        )}
      </div>
    </FormDialog>
  );
}

const SEM_DESTINO = "__sem__";

/** Juntar e "excluir em uso" são a mesma pergunta: para onde vão os lançamentos. */
function Mover({
  item,
  excluindo,
  texto,
  opcoes,
  sugerido,
  isPending,
  onClose,
  onMover,
}: {
  item: CadastroFinanceiro;
  excluindo: boolean;
  texto: (typeof TEXTO)[TabelaCadastro];
  opcoes: CadastroFinanceiro[];
  sugerido?: string;
  isPending: boolean;
  onClose: () => void;
  onMover: (para: string | null) => void;
}) {
  const [para, setPara] = useState(sugerido ?? "");
  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      zClassName="z-70"
      size="sm"
      title={excluindo ? `Excluir "${item.nome}"` : `Juntar "${item.nome}"`}
      description={
        item.usos > 0
          ? `${lancamentos(item.usos)} ${item.usos === 1 ? "usa" : "usam"} este cadastro. Escolha para onde ${item.usos === 1 ? "vai" : "vão"}. Não dá para desfazer.`
          : `Nenhum lançamento usa este cadastro. Ele sai da lista.`
      }
      submitLabel={excluindo ? "Excluir" : "Juntar"}
      submitVariant={excluindo ? "destructive" : "brand"}
      onSubmit={() => onMover(para === SEM_DESTINO ? null : para)}
      isPending={isPending}
      submitDisabled={!para}
    >
      <div className="space-y-1.5">
        <Label htmlFor="cadastro-destino">Passar para</Label>
        <Select value={para} onValueChange={setPara}>
          <SelectTrigger id="cadastro-destino">
            <SelectValue placeholder="Escolha" />
          </SelectTrigger>
          <SelectContent className="z-80">
            {opcoes.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.nome}
              </SelectItem>
            ))}
            {excluindo && <SelectItem value={SEM_DESTINO}>Deixar {texto.sem}</SelectItem>}
          </SelectContent>
        </Select>
      </div>
    </FormDialog>
  );
}
