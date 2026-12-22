import { useState } from "react";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { useConciliarVarios, useIgnorarMovimento, useLancarMovimento } from "../../hooks/useConciliacao";
import type { FiltersData } from "../../hooks/useLancamentosFiltersData";
import { sugestaoDeLancamento, type LinhaConciliacao } from "../../lib/conciliacao";
import { distribuir } from "@/lib/pagamento";
import { EscolherLancamentos, type Escolha as Escolhidos } from "./EscolherLancamentos";

const NENHUM = "nenhum";

type Props = {
  linha: LinhaConciliacao;
  categorias: FiltersData["categorias"];
  projetos: FiltersData["projetos"];
  onFechar: () => void;
};

/**
 * Movimentação sem par claro: a pessoa aponta o que ela pagou (um ou vários lançamentos), cria um novo
 * ou diz por que ela fica de fora.
 */
export function SemParDialog({ linha, categorias, projetos, onFechar }: Props) {
  const dinheiro = useMoneyMask();
  const lancar = useLancarMovimento();
  const ignorar = useIgnorarMovimento();
  const [sugestao] = useState(() => sugestaoDeLancamento(linha, categorias));
  const varios = useConciliarVarios();
  // Tarifa, imposto e juros raramente têm lançamento esperando: nesses, criar é o caminho provável.
  const [acao, setAcao] = useState(sugestao.descricao === linha.descricao ? "escolher" : "lancar");
  const [escolhidos, setEscolhidos] = useState<Escolhidos>({ marcados: [], sobra: "aberto" });
  const conta = distribuir(linha.valor, escolhidos.marcados, escolhidos.sobra);
  const [descricao, setDescricao] = useState(sugestao.descricao);
  const [categoria, setCategoria] = useState(sugestao.categoriaId ?? NENHUM);
  const [projeto, setProjeto] = useState(NENHUM);
  const [motivo, setMotivo] = useState("");

  const entrada = linha.valor > 0;
  const tipo = entrada ? "receita" : "despesa";
  const lancando = acao === "lancar";
  const escolhendo = acao === "escolher";

  const salvar = () => {
    if (escolhendo) {
      if (conta.itens) varios.mutate({ movimento: linha.id, itens: conta.itens }, { onSuccess: onFechar });
      return;
    }
    return lancando
      ? lancar.mutate(
          {
            movimento: linha.id,
            descricao: descricao.trim(),
            categoriaId: categoria === NENHUM ? null : categoria,
            projetoId: projeto === NENHUM ? null : projeto,
          },
          { onSuccess: onFechar }
        )
      : ignorar.mutate({ movimento: linha.id, motivo: motivo.trim() }, { onSuccess: onFechar });
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      title="O que é esta movimentação?"
      description={`${linha.descricao}, ${formatDate(linha.data)}, ${dinheiro(linha.valor)}`}
      submitLabel={escolhendo ? "Conciliar" : lancando ? `Lançar ${tipo}` : "Deixar de fora"}
      submitDisabled={escolhendo ? !conta.itens : lancando ? !descricao.trim() : !motivo.trim()}
      isPending={lancar.isPending || ignorar.isPending || varios.isPending}
      onSubmit={salvar}
    >
      <EscolhaChips
        ariaLabel="O que fazer"
        value={acao}
        onChange={setAcao}
        opcoes={[
          { value: "escolher", label: "Já está lançado" },
          { value: "lancar", label: `Lançar como ${tipo}` },
          { value: "ignorar", label: "Deixar de fora" },
        ]}
      />
      {escolhendo ? (
        <EscolherLancamentos linha={linha} escolha={escolhidos} conta={conta} onChange={setEscolhidos} />
      ) : lancando ? (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="sem-par-descricao">Descrição</Label>
            <Input
              id="sem-par-descricao"
              value={descricao}
              maxLength={300}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Escolha
              id="sem-par-categoria"
              rotulo="Categoria"
              vazio="Sem categoria"
              value={categoria}
              onChange={setCategoria}
              opcoes={categorias.filter((c) => !c.tipo || c.tipo.toLowerCase() === tipo)}
            />
            <Escolha
              id="sem-par-projeto"
              rotulo="Projeto"
              vazio="Nenhum"
              value={projeto}
              onChange={setProjeto}
              opcoes={projetos}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Entra como {entrada ? "recebida" : "paga"} em {formatDate(linha.data)}, nesta conta.
          </p>
        </>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="sem-par-motivo">Motivo</Label>
          <Input
            id="sem-par-motivo"
            value={motivo}
            maxLength={300}
            placeholder="Ex.: transferência para conta que não está na Pilar"
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>
      )}
    </FormDialog>
  );
}

type EscolhaProps = {
  id: string;
  rotulo: string;
  vazio: string;
  value: string;
  onChange: (v: string) => void;
  opcoes: { id: string; nome: string }[];
};

function Escolha({ id, rotulo, vazio, value, onChange, opcoes }: EscolhaProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NENHUM}>{vazio}</SelectItem>
          {opcoes.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
