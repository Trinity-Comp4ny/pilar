import { useState } from "react";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { useIgnorarMovimento, useLancarMovimento } from "../../hooks/useConciliacao";
import type { FiltersData } from "../../hooks/useLancamentosFiltersData";
import { sugestaoDeLancamento, type LinhaConciliacao } from "../../lib/conciliacao";

const NENHUM = "nenhum";

type Props = {
  linha: LinhaConciliacao;
  categorias: FiltersData["categorias"];
  projetos: FiltersData["projetos"];
  onFechar: () => void;
};

/** Movimentação sem lançamento correspondente: a pessoa cria um ou diz por que ela fica de fora. */
export function SemParDialog({ linha, categorias, projetos, onFechar }: Props) {
  const dinheiro = useMoneyMask();
  const lancar = useLancarMovimento();
  const ignorar = useIgnorarMovimento();
  const [sugestao] = useState(() => sugestaoDeLancamento(linha, categorias));
  const [acao, setAcao] = useState("lancar");
  const [descricao, setDescricao] = useState(sugestao.descricao);
  const [categoria, setCategoria] = useState(sugestao.categoriaId ?? NENHUM);
  const [projeto, setProjeto] = useState(NENHUM);
  const [motivo, setMotivo] = useState("");

  const entrada = linha.valor > 0;
  const tipo = entrada ? "receita" : "despesa";
  const lancando = acao === "lancar";

  const salvar = () =>
    lancando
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

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      title="Movimentação sem par"
      description={`${linha.descricao}, ${formatDate(linha.data)}, ${dinheiro(linha.valor)}`}
      submitLabel={lancando ? `Lançar ${tipo}` : "Deixar de fora"}
      submitDisabled={lancando ? !descricao.trim() : !motivo.trim()}
      isPending={lancar.isPending || ignorar.isPending}
      onSubmit={salvar}
    >
      <EscolhaChips
        ariaLabel="O que fazer"
        value={acao}
        onChange={setAcao}
        opcoes={[
          { value: "lancar", label: `Lançar como ${tipo}` },
          { value: "ignorar", label: "Deixar de fora" },
        ]}
      />
      {lancando ? (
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
