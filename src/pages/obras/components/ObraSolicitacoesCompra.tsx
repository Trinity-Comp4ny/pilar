import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormDialog } from "@/components/FormDialog";
import { formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { supabase } from "@/integrations/supabase/client";

const rotulos = {
  a_pedir: "A pedir",
  aguardando: "Aguardando aprovação",
  aprovado: "Solicitação aprovada",
  devolvido: "Devolvido para ajuste",
};

interface Solicitacao {
  id: string;
  descricao: string;
  quantidade: number;
  unidade: string;
  necessidade_em: string | null;
  status: keyof typeof rotulos;
  motivo: string | null;
}

interface Consulta {
  pode_decidir: boolean;
  pedidos: Solicitacao[];
}

export function ObraSolicitacoesCompra({ obraId, canEdit }: { obraId: string; canEdit: boolean }) {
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
  const mutacao = useMutation({
    mutationFn: async ({ acao, dados }: { acao: string; dados: Record<string, string> }) => {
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
              {pedido.motivo && <p className="text-muted-foreground">{pedido.motivo}</p>}
            </div>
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
