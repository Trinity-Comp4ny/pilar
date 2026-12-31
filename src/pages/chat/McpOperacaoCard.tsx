import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";
import { tituloOperacao } from "@/lib/pedidosMcp";
import { recusaMcp } from "./recusaMcp";
import { type PedidoOperacaoMcp, useMcpOperacoesRevisar } from "./hooks/useMcpOperacoes";

const TEXTOS = {
  converter_lead: {
    efeito: "O lead vira um cliente e passa a Ganho. Não dá para desfazer por aqui.",
    acao: "Converter",
    feito: "Cliente criado",
  },
  converter_proposta: {
    efeito: "A proposta vira um projeto, com as disciplinas dela. Não dá para desfazer por aqui.",
    acao: "Converter",
    feito: "Projeto criado",
  },
  convidar_portal: {
    efeito: "Um e-mail com o convite de acesso é enviado em nome do escritório.",
    acao: "Enviar convite",
    feito: "Convite enviado",
  },
  marcar_recebido: { efeito: "A receita passa a Recebido e entra no caixa.", acao: "Dar baixa", feito: "Baixa feita" },
  marcar_pago: { efeito: "A despesa passa a Pago e sai do caixa.", acao: "Dar baixa", feito: "Baixa feita" },
  quitar_parcela: { efeito: "As parcelas em aberto são quitadas agora.", acao: "Quitar", feito: "Parcelas quitadas" },
  pagar_fatura: { efeito: "A fatura é paga com o saldo da conta.", acao: "Pagar fatura", feito: "Fatura paga" },
  criar_conta: { efeito: "A conta passa a aparecer no Financeiro.", acao: "Criar conta", feito: "Conta criada" },
  criar_cartao: { efeito: "O cartão passa a aparecer no Financeiro.", acao: "Criar cartão", feito: "Cartão criado" },
  criar_marco: { efeito: "O marco entra no faturamento do projeto.", acao: "Criar marco", feito: "Marco criado" },
  criar_aditivo: {
    efeito: "O aditivo é criado como rascunho, com 30% sobre o custo dos itens.",
    acao: "Criar aditivo",
    feito: "Aditivo criado",
  },
  criar_pessoa: {
    efeito: "A pessoa entra em Pessoas. CPF e PIS você completa lá.",
    acao: "Cadastrar",
    feito: "Pessoa cadastrada",
  },
  fechar_folha: {
    efeito: "A folha do mês é fechada com estes valores. Para ajustar alguém, feche pela tela da Folha.",
    acao: "Fechar folha",
    feito: "Folha fechada",
  },
} as const;

/** Folha: quantas pessoas e quanto, calculado aqui com a permissão de quem está na tela. */
function useResumoFolha(pedido: PedidoOperacaoMcp) {
  const money = useMoneyMask();
  const ehFolha = pedido.operacao === "fechar_folha";
  const previa = useQuery({
    queryKey: ["folha-preview-pedido", pedido.mes, pedido.ano],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_folha_preview", { p_mes: pedido.mes!, p_ano: pedido.ano! });
      if (error) throw error;
      return data ?? [];
    },
    enabled: ehFolha,
  });
  if (!ehFolha) return { texto: null, impede: false };
  if (previa.isError) return { texto: "Não foi possível calcular a folha", impede: true };
  if (!previa.data) return { texto: "Calculando a folha…", impede: true };
  const n = previa.data.length;
  if (n === 0) return { texto: "Nenhuma pessoa ativa para a folha", impede: true };
  const total = previa.data.reduce((soma, l) => soma + Number(l.total_receber), 0);
  return { texto: `${n} ${n === 1 ? "pessoa" : "pessoas"} · total ${money(total)}`, impede: false };
}

export function McpOperacaoCard({ pedido }: { pedido: PedidoOperacaoMcp }) {
  const [decisao, setDecisao] = useState<"aprovar" | "rejeitar" | null>(null);
  const revisar = useMcpOperacoesRevisar();
  const texto = TEXTOS[pedido.operacao];
  const titulo = tituloOperacao(pedido.operacao, pedido.titulo);
  const money = useMoneyMask();
  const folha = useResumoFolha(pedido);
  const valor = pedido.valor != null ? money(pedido.valor) : null;
  const resumo = [
    valor && pedido.operacao === "criar_pessoa" ? `Salário ${valor}` : valor,
    folha.texto,
    pedido.detalhe,
    pedido.data ? `em ${formatDate(pedido.data)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const confirmar = async () => {
    if (!decisao) return;
    try {
      await revisar.mutateAsync({ pedido, aprovar: decisao === "aprovar" });
      toast.success(decisao === "aprovar" ? texto.feito : "Solicitação rejeitada");
      setDecisao(null);
    } catch (e) {
      const { motivo, definitiva } = recusaMcp(e);
      if (definitiva) setDecisao(null);
      toast.error("Não foi possível concluir o pedido", { description: motivo });
    }
  };

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs text-muted-foreground">App de IA</p>
          <h3 className="break-words text-sm font-semibold text-ink">{titulo}</h3>
          {pedido.email && <p className="break-all text-sm text-ink-soft">{pedido.email}</p>}
          {resumo && <p className="break-words text-sm tabular-nums text-ink-soft">{resumo}</p>}
        </div>
        <p className="text-sm text-muted-foreground">{texto.efeito}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setDecisao("rejeitar")}>
            Rejeitar
          </Button>
          <Button variant="brand" size="sm" disabled={folha.impede} onClick={() => setDecisao("aprovar")}>
            {texto.acao}
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={!!decisao}
        onOpenChange={(open) => {
          if (!open && !revisar.isPending) setDecisao(null);
        }}
        title={decisao === "aprovar" ? `${texto.acao}?` : "Rejeitar solicitação?"}
        itemName={pedido.email ?? [pedido.titulo, resumo].filter(Boolean).join(" · ")}
        description={decisao === "aprovar" ? texto.efeito : "O pedido é encerrado sem mudar nada."}
        variant={decisao === "aprovar" ? "default" : "destructive"}
        confirmText={decisao === "aprovar" ? texto.acao : "Rejeitar"}
        loading={revisar.isPending}
        keepOpen
        onConfirm={() => void confirmar()}
      />
    </Card>
  );
}
