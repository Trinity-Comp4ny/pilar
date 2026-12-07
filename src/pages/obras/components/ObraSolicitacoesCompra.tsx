import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormDialog } from "@/components/FormDialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { supabase } from "@/integrations/supabase/client";

import type { CotacaoComPropostas } from "../hooks/useObraCotacoes";
import type { Json } from "@/integrations/supabase/types";

const rotulos = {
  a_pedir: "A pedir",
  aguardando: "Aguardando aprovação",
  aprovado: "Solicitação aprovada",
  devolvido: "Devolvido para ajuste",
};

type TermosCompra = {
  cotacao_id: string;
  descricao: string;
  fornecedor: string;
  valor: number;
  quantidade: number | null;
  unidade: string | null;
  condicao_pagamento: string | null;
  prazo_entrega_dias: number | null;
};

interface Solicitacao {
  id: string;
  descricao: string;
  quantidade: number;
  unidade: string;
  necessidade_em: string | null;
  status: keyof typeof rotulos;
  motivo: string | null;
  termos_compra?: TermosCompra | null;
  gasto_autorizado_em?: string | null;
  confirmacao_fornecedor?: {
    responsavel_nome: string;
    previsao_entrega: string;
    referencia: string | null;
  } | null;
}

interface Consulta {
  pode_decidir: boolean;
  pode_autorizar?: boolean;
  responsaveis?: { id: string; nome: string }[];
  pedidos: Solicitacao[];
}

export function ObraSolicitacoesCompra({
  obraId,
  canEdit,
  cotacoes = [],
}: {
  obraId: string;
  canEdit: boolean;
  cotacoes?: CotacaoComPropostas[];
}) {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const pedidoDoLink = params.get("pedido");
  const destaque = useRef<HTMLLIElement>(null);
  const queryKey = ["obra-solicitacoes-compra", obraId];
  const consulta = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("rpc_obra_solicitacao_compra", {
        p_obra_id: obraId,
        p_acao: "listar",
      });
      if (error) throw error;
      return data as unknown as Consulta | null;
    },
  });
  const [form, setForm] = useState<{
    id: string;
    descricao: string;
    quantidade: string;
    unidade: string;
    data: string;
    ajustar?: boolean;
  } | null>(null);
  const [devolucao, setDevolucao] = useState<{ id: string; motivo: string } | null>(null);
  const [vinculo, setVinculo] = useState<{ id: string; cotacaoId: string } | null>(null);
  const [autorizacao, setAutorizacao] = useState<{ id: string; termos: TermosCompra } | null>(null);
  const [confirmacao, setConfirmacao] = useState<{
    id: string;
    responsavel_id: string;
    previsao_entrega: string;
    referencia: string;
  } | null>(null);
  const opcoesCotacao = cotacoes.filter(
    (cotacao) =>
      cotacao.tipo === "item" &&
      cotacao.status === "decidida" &&
      cotacao.propostas.some((proposta) => proposta.id === cotacao.proposta_vencedora_id)
  );
  const mutacao = useMutation({
    mutationFn: async ({ acao, dados }: { acao: string; dados: Record<string, Json> }) => {
      const { error } = await supabase.rpc("rpc_obra_solicitacao_compra", {
        p_obra_id: obraId,
        p_acao: acao,
        p_dados: dados,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setForm(null);
      setDevolucao(null);
      setVinculo(null);
      setAutorizacao(null);
      setConfirmacao(null);
      void qc.invalidateQueries({ queryKey });
      toast.success("Solicitação atualizada");
    },
    onError: (error) => {
      toast.error(getSafeErrorMessage(error, "Não foi possível atualizar a solicitação."));
      void qc.invalidateQueries({ queryKey });
    },
  });
  const pedidoEncontrado = consulta.data?.pedidos.some((pedido) => pedido.id === pedidoDoLink);
  useEffect(() => {
    if (pedidoEncontrado) destaque.current?.focus();
  }, [pedidoDoLink, pedidoEncontrado]);

  return (
    <section aria-labelledby="titulo-solicitacoes-compra" className="space-y-3 rounded-2xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-solicitacoes-compra" className="text-sm font-semibold">
          Solicitações de compra
        </h2>
        {canEdit && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setForm({ id: crypto.randomUUID(), descricao: "", quantidade: "", unidade: "", data: "" })}
          >
            Nova solicitação
          </Button>
        )}
      </div>
      {consulta.isPending && <p role="status">Carregando solicitações…</p>}
      {consulta.isError && (
        <div role="alert" className="flex items-center gap-2 text-sm">
          Não foi possível carregar as solicitações.
          <Button size="sm" variant="ghost" onClick={() => void consulta.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {consulta.data?.pedidos.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhuma solicitação registrada nesta obra.</p>
      )}
      <ul className="divide-y">
        {consulta.data?.pedidos.map((pedido) => (
          <li
            key={pedido.id}
            ref={pedido.id === pedidoDoLink ? destaque : undefined}
            tabIndex={pedido.id === pedidoDoLink ? -1 : undefined}
            className="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <div className="text-sm">
              <p className="font-medium">{pedido.descricao}</p>
              <p className="text-muted-foreground">
                {pedido.quantidade} {pedido.unidade} · {rotulos[pedido.status]}
                {pedido.necessidade_em && ` · Necessário em ${formatDate(pedido.necessidade_em)}`}
              </p>
              {pedido.termos_compra && (
                <p className="text-muted-foreground">
                  <Link className="underline" to={`?tab=cotacoes&cotacao=${pedido.termos_compra.cotacao_id}`}>
                    {pedido.termos_compra.descricao}
                  </Link>
                  {" · "}
                  {pedido.termos_compra.fornecedor} · {formatCurrency(pedido.termos_compra.valor)}
                  {pedido.confirmacao_fornecedor ? " · A receber" : pedido.gasto_autorizado_em && " · Gasto autorizado"}
                </p>
              )}
              {pedido.confirmacao_fornecedor && (
                <p className="text-muted-foreground">
                  Recebimento: {pedido.confirmacao_fornecedor.responsavel_nome} ·{" "}
                  {formatDate(pedido.confirmacao_fornecedor.previsao_entrega)}
                  {pedido.confirmacao_fornecedor.referencia && ` · Ref. ${pedido.confirmacao_fornecedor.referencia}`}
                </p>
              )}
              {pedido.motivo && <p className="text-muted-foreground">{pedido.motivo}</p>}
            </div>
            {canEdit && pedido.status === "aprovado" && !pedido.gasto_autorizado_em && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={mutacao.isPending}
                  onClick={() => setVinculo({ id: pedido.id, cotacaoId: pedido.termos_compra?.cotacao_id ?? "" })}
                >
                  {pedido.termos_compra ? "Atualizar vínculo" : "Vincular cotação"}
                </Button>
                {consulta.data?.pode_autorizar && pedido.termos_compra && (
                  <Button
                    size="sm"
                    disabled={mutacao.isPending}
                    onClick={() => {
                      if (pedido.termos_compra) setAutorizacao({ id: pedido.id, termos: pedido.termos_compra });
                    }}
                  >
                    Autorizar gasto
                  </Button>
                )}
              </div>
            )}
            {canEdit && pedido.gasto_autorizado_em && !pedido.confirmacao_fornecedor && (
              <Button
                size="sm"
                variant="outline"
                disabled={mutacao.isPending}
                onClick={() =>
                  setConfirmacao({ id: pedido.id, responsavel_id: "", previsao_entrega: "", referencia: "" })
                }
              >
                Registrar confirmação do fornecedor
              </Button>
            )}
            {canEdit && pedido.status === "a_pedir" && (
              <Button
                size="sm"
                variant="outline"
                disabled={mutacao.isPending}
                onClick={() => mutacao.mutate({ acao: "enviar", dados: { id: pedido.id } })}
              >
                Enviar para aprovação
              </Button>
            )}
            {canEdit && pedido.status === "devolvido" && (
              <Button
                size="sm"
                variant="outline"
                disabled={mutacao.isPending}
                onClick={() =>
                  setForm({
                    id: pedido.id,
                    descricao: pedido.descricao,
                    quantidade: String(pedido.quantidade),
                    unidade: pedido.unidade,
                    data: pedido.necessidade_em ?? "",
                    ajustar: true,
                  })
                }
              >
                Corrigir solicitação
              </Button>
            )}
            {canEdit && consulta.data?.pode_decidir && pedido.status === "aguardando" && (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={mutacao.isPending}
                  onClick={() => setDevolucao({ id: pedido.id, motivo: "" })}
                >
                  Devolver
                </Button>
                <Button
                  size="sm"
                  disabled={mutacao.isPending}
                  onClick={() => mutacao.mutate({ acao: "aprovar", dados: { id: pedido.id } })}
                >
                  Aprovar solicitação
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {vinculo && (
        <FormDialog
          open
          title="Vincular cotação"
          onOpenChange={(open) => !open && setVinculo(null)}
          onSubmit={() =>
            mutacao.mutate({ acao: "vincular_cotacao", dados: { id: vinculo.id, cotacao_id: vinculo.cotacaoId } })
          }
          isPending={mutacao.isPending}
          submitDisabled={!opcoesCotacao.some((cotacao) => cotacao.id === vinculo.cotacaoId)}
          submitLabel="Vincular cotação"
        >
          {opcoesCotacao.length ? (
            <div className="space-y-2">
              <Label htmlFor="compra-cotacao">Cotação com proposta vencedora</Label>
              <select
                id="compra-cotacao"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={vinculo.cotacaoId}
                onChange={(e) => setVinculo({ ...vinculo, cotacaoId: e.target.value })}
              >
                <option value="">Selecione a cotação</option>
                {opcoesCotacao.map((cotacao) => (
                  <option key={cotacao.id} value={cotacao.id}>
                    {cotacao.descricao}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Escolha a proposta vencedora em uma cotação de item da obra.
            </p>
          )}
        </FormDialog>
      )}
      {autorizacao && (
        <FormDialog
          open
          title="Autorizar gasto"
          onOpenChange={(open) => !open && setAutorizacao(null)}
          onSubmit={() => mutacao.mutate({ acao: "autorizar_gasto", dados: autorizacao })}
          isPending={mutacao.isPending}
          submitLabel="Confirmar autorização"
        >
          <div className="space-y-1 text-sm">
            <p className="font-medium">{autorizacao.termos.descricao}</p>
            <p>{autorizacao.termos.fornecedor}</p>
            <p>Valor da proposta · {formatCurrency(autorizacao.termos.valor)}</p>
            {autorizacao.termos.quantidade !== null && (
              <p>
                Quantidade · {autorizacao.termos.quantidade} {autorizacao.termos.unidade}
              </p>
            )}
            {autorizacao.termos.condicao_pagamento && <p>{autorizacao.termos.condicao_pagamento}</p>}
            {autorizacao.termos.prazo_entrega_dias !== null && (
              <p>Prazo de entrega · {autorizacao.termos.prazo_entrega_dias} dia(s)</p>
            )}
            <p className="text-muted-foreground">A autorização ficará registrada nesta solicitação.</p>
          </div>
        </FormDialog>
      )}
      {confirmacao && (
        <FormDialog
          open
          title="Registrar confirmação do fornecedor"
          description="Use após o fornecedor confirmar o pedido. A previsão e o responsável ficam registrados na obra."
          onOpenChange={(open) => !open && setConfirmacao(null)}
          onSubmit={() => mutacao.mutate({ acao: "confirmar_fornecedor", dados: confirmacao })}
          isPending={mutacao.isPending}
          submitDisabled={!confirmacao.responsavel_id || !confirmacao.previsao_entrega}
          submitLabel="Registrar confirmação"
        >
          <Label htmlFor="compra-recebedor">Responsável pelo recebimento</Label>
          <select
            id="compra-recebedor"
            className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            value={confirmacao.responsavel_id}
            onChange={(e) => setConfirmacao({ ...confirmacao, responsavel_id: e.target.value })}
          >
            <option value="">Selecione uma pessoa da equipe</option>
            {consulta.data?.responsaveis?.map((pessoa) => (
              <option key={pessoa.id} value={pessoa.id}>
                {pessoa.nome}
              </option>
            ))}
          </select>
          <Label htmlFor="compra-previsao">Previsão de entrega</Label>
          <Input
            id="compra-previsao"
            type="date"
            value={confirmacao.previsao_entrega}
            onChange={(e) => setConfirmacao({ ...confirmacao, previsao_entrega: e.target.value })}
          />
          <Label htmlFor="compra-referencia">Referência do fornecedor (opcional)</Label>
          <Input
            id="compra-referencia"
            maxLength={120}
            value={confirmacao.referencia}
            onChange={(e) => setConfirmacao({ ...confirmacao, referencia: e.target.value })}
          />
        </FormDialog>
      )}
      {form && (
        <FormDialog
          open
          title={form.ajustar ? "Corrigir solicitação de compra" : "Nova solicitação de compra"}
          onOpenChange={(open) => !open && setForm(null)}
          onSubmit={() =>
            mutacao.mutate({
              acao: form.ajustar ? "ajustar" : "criar",
              dados: {
                id: form.id,
                descricao: form.descricao,
                quantidade: form.quantidade,
                unidade: form.unidade,
                necessidade_em: form.data,
              },
            })
          }
          isPending={mutacao.isPending}
          submitDisabled={!form.descricao.trim() || !form.unidade.trim() || !(Number(form.quantidade) > 0)}
        >
          <Label htmlFor="compra-descricao">Material ou serviço</Label>
          <Input
            id="compra-descricao"
            maxLength={300}
            value={form.descricao}
            onChange={(e) => setForm({ ...form, descricao: e.target.value })}
          />
          <Label htmlFor="compra-quantidade">Quantidade</Label>
          <Input
            id="compra-quantidade"
            type="number"
            min="0.001"
            step="0.001"
            value={form.quantidade}
            onChange={(e) => setForm({ ...form, quantidade: e.target.value })}
          />
          <Label htmlFor="compra-unidade">Unidade</Label>
          <Input
            id="compra-unidade"
            maxLength={30}
            value={form.unidade}
            onChange={(e) => setForm({ ...form, unidade: e.target.value })}
          />
          <Label htmlFor="compra-data">Data de necessidade</Label>
          <Input
            id="compra-data"
            type="date"
            value={form.data}
            onChange={(e) => setForm({ ...form, data: e.target.value })}
          />
        </FormDialog>
      )}
      {devolucao && (
        <FormDialog
          open
          title="Devolver solicitação"
          onOpenChange={(open) => !open && setDevolucao(null)}
          onSubmit={() => mutacao.mutate({ acao: "devolver", dados: devolucao })}
          isPending={mutacao.isPending}
          submitDisabled={!devolucao.motivo.trim()}
          submitLabel="Devolver"
        >
          <Label htmlFor="compra-motivo">Motivo</Label>
          <Input
            id="compra-motivo"
            maxLength={500}
            value={devolucao.motivo}
            onChange={(e) => setDevolucao({ ...devolucao, motivo: e.target.value })}
          />
        </FormDialog>
      )}
    </section>
  );
}
