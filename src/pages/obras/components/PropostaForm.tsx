import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCriarFornecedor } from "@/hooks/useFornecedorDetalhe";
import { supabase } from "@/integrations/supabase/client";
import { urlHttp } from "@/lib/urlSegura";
import {
  useSaveProposta,
  type PropostaComFornecedor,
  type PropostaItemInput,
} from "@/pages/obras/hooks/useObraCotacoes";
import { toItemDraft, type ItemDraft } from "@/pages/obras/lib/itensProposta";
import { ItensEditor } from "./ItensEditor";

const OUTRO = "__outro__";
// Opção que cria o cadastro na hora (evita a dívida de reconciliação na origem).
const NOVO = "__novo__";

/** Na própria cotação: adiciona ou edita a proposta de um fornecedor (do cadastro ou nome livre), com itens. */
export function PropostaForm({
  onFechar,
  obraId,
  cotacaoId,
  proposta,
}: {
  onFechar: () => void;
  obraId: string;
  cotacaoId: string;
  proposta?: PropostaComFornecedor | null;
}) {
  const isEdit = !!proposta;
  const tinhaItens = (proposta?.itens?.length ?? 0) > 0;
  const { data: fornecedores = [] } = useFornecedoresLite();
  const save = useSaveProposta(obraId, cotacaoId);
  const criarFornecedor = useCriarFornecedor();

  // Nova proposta começa sem seleção (placeholder) para incentivar escolher o
  // cadastro em vez de cair no texto livre. Na edição, mantém o que já tinha.
  const [fornecedorId, setFornecedorId] = useState(proposta ? (proposta.fornecedor_id ?? OUTRO) : "");
  const [fornecedorNome, setFornecedorNome] = useState(proposta?.fornecedor_nome ?? "");
  const [valor, setValor] = useState(proposta && !tinhaItens ? String(proposta.valor) : "");
  const [prazo, setPrazo] = useState(proposta?.prazo_entrega_dias != null ? String(proposta.prazo_entrega_dias) : "");
  const [condicao, setCondicao] = useState(proposta?.condicao_pagamento ?? "");
  const [link, setLink] = useState(proposta?.link_orcamento ?? "");
  const [itens, setItens] = useState<ItemDraft[]>(() => (proposta?.itens ?? []).map(toItemDraft));

  const usaNomeLivre = fornecedorId === OUTRO;
  const usaNovo = fornecedorId === NOVO;
  const precisaNome = usaNomeLivre || usaNovo;
  const temItens = itens.length > 0;
  const totalItens = useMemo(() => itens.reduce((s, it) => s + (Number(it.valor_total) || 0), 0), [itens]);

  const submit = async () => {
    if (fornecedorId === "") {
      toast.error("Selecione um fornecedor");
      return;
    }
    if (precisaNome && !fornecedorNome.trim()) {
      toast.error("Informe o nome do fornecedor");
      return;
    }

    let itensInput: PropostaItemInput[] | undefined;
    let valorFinal: number;

    if (temItens) {
      if (itens.some((it) => !it.descricao.trim())) {
        toast.error("Todo item precisa de descrição");
        return;
      }
      itensInput = itens.map((it) => ({
        descricao: it.descricao.trim(),
        quantidade: it.quantidade ? Number(it.quantidade) : null,
        unidade: it.unidade.trim() || null,
        preco_unitario: it.preco_unitario ? Number(it.preco_unitario) : null,
        valor_total: Number(it.valor_total) || 0,
      }));
      valorFinal = totalItens;
    } else {
      valorFinal = Number(valor);
      if (!Number.isFinite(valorFinal) || valorFinal < 0) {
        toast.error("Informe um valor válido");
        return;
      }
      // Edição que esvaziou a cesta: sincroniza para apagar os itens antigos.
      itensInput = isEdit && tinhaItens ? [] : undefined;
    }

    const linkSeguro = link.trim() ? urlHttp(link) : null;
    if (link.trim() && !linkSeguro) {
      toast.error("O link do orçamento precisa começar com http:// ou https://");
      return;
    }

    // "Cadastrar novo": cria o fornecedor na hora e usa o id (já entra vinculado).
    let fornecedorIdFinal: string | null;
    let fornecedorNomeFinal: string | null;
    try {
      if (usaNovo) {
        fornecedorIdFinal = await criarFornecedor.mutateAsync(fornecedorNome.trim());
        fornecedorNomeFinal = null;
      } else if (usaNomeLivre) {
        fornecedorIdFinal = null;
        fornecedorNomeFinal = fornecedorNome.trim();
      } else {
        fornecedorIdFinal = fornecedorId;
        fornecedorNomeFinal = null;
      }
    } catch (e) {
      toast.error("Não foi possível cadastrar o fornecedor", {
        description: e instanceof Error ? e.message : "Tente novamente",
      });
      return;
    }

    try {
      await save.mutateAsync({
        id: proposta?.id,
        fornecedor_id: fornecedorIdFinal,
        fornecedor_nome: fornecedorNomeFinal,
        valor: valorFinal,
        prazo_entrega_dias: prazo ? Number(prazo) : null,
        condicao_pagamento: condicao.trim() || null,
        link_orcamento: linkSeguro,
        itens: itensInput,
      });
      toast.success(isEdit ? "Proposta atualizada" : "Proposta adicionada");
      onFechar();
    } catch (e) {
      toast.error("Não foi possível salvar", { description: e instanceof Error ? e.message : "Tente novamente" });
    }
  };

  const ocupado = save.isPending || criarFornecedor.isPending;

  return (
    <form
      noValidate
      aria-label={isEdit ? "Editar proposta" : "Nova proposta"}
      className="space-y-4 rounded-lg border border-border bg-muted/40 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm font-medium text-ink">{isEdit ? "Editar proposta" : "Nova proposta"}</p>
      <div className="space-y-1.5">
        <Label>Fornecedor</Label>
        <Select value={fornecedorId} onValueChange={setFornecedorId}>
          <SelectTrigger>
            <SelectValue placeholder="Selecione o fornecedor" />
          </SelectTrigger>
          <SelectContent>
            {fornecedores.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.nome}
              </SelectItem>
            ))}
            <SelectItem value={NOVO}>+ Cadastrar novo fornecedor</SelectItem>
            <SelectItem value={OUTRO}>Outro (só nesta cotação)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {precisaNome && (
        <div className="space-y-1.5">
          <Label htmlFor="prop-nome">{usaNovo ? "Nome do novo fornecedor" : "Nome do fornecedor"}</Label>
          <Input
            id="prop-nome"
            value={fornecedorNome}
            onChange={(e) => setFornecedorNome(e.target.value)}
            placeholder="Ex.: Depósito São João"
          />
          {usaNovo && (
            <p className="text-xs text-muted-foreground">Fica salvo no cadastro e vale para as próximas cotações.</p>
          )}
        </div>
      )}

      <div className="space-y-2 rounded-lg border border-black/5 bg-muted/30 p-3">
        <div>
          <Label>Itens da cesta</Label>
          <p className="text-xs text-muted-foreground">Materiais deste fornecedor. Adicione ou ajuste à mão.</p>
        </div>
        <ItensEditor itens={itens} setItens={setItens} />
      </div>

      {/* Valor manual só quando ainda não há itens: com itens, vale a soma. */}
      {!temItens && (
        <div className="space-y-1.5">
          <Label htmlFor="prop-valor">Valor total (R$)</Label>
          <Input
            id="prop-valor"
            type="number"
            step="0.01"
            min="0"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="0,00"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="prop-prazo">Prazo de entrega (dias)</Label>
          <Input
            id="prop-prazo"
            type="number"
            min="0"
            value={prazo}
            onChange={(e) => setPrazo(e.target.value)}
            placeholder="Opcional"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prop-cond">Condição de pagamento</Label>
          <Input
            id="prop-cond"
            value={condicao}
            onChange={(e) => setCondicao(e.target.value)}
            placeholder="Ex.: à vista, 30/60 dias"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="prop-link">Link do orçamento</Label>
        <Input
          id="prop-link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Cole o link do PDF/arquivo (Drive, e-mail)"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onFechar} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" variant="brand" loading={ocupado}>
          {isEdit ? "Salvar" : "Adicionar"}
        </Button>
      </div>
    </form>
  );
}

function useFornecedoresLite() {
  return useQuery({
    queryKey: ["fornecedores-lite"],
    queryFn: async (): Promise<{ id: string; nome: string }[]> => {
      const { data, error } = await supabase
        .from("fornecedores")
        .select("id, nome")
        .is("deleted_at", null)
        .order("nome");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60 * 5,
  });
}
