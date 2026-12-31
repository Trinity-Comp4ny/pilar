import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { tituloOperacao } from "@/lib/pedidosMcp";
import { getSafeErrorMessage } from "@/lib/safeError";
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
} as const;

export function McpOperacaoCard({ pedido }: { pedido: PedidoOperacaoMcp }) {
  const [decisao, setDecisao] = useState<"aprovar" | "rejeitar" | null>(null);
  const revisar = useMcpOperacoesRevisar();
  const texto = TEXTOS[pedido.operacao];
  const titulo = tituloOperacao(pedido.operacao, pedido.titulo);
  const money = useMoneyMask();
  const resumo = [
    pedido.valor != null ? money(pedido.valor) : null,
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
      toast.error("Não foi possível concluir o pedido", {
        description: getSafeErrorMessage(e, "Confira as permissões e tente novamente."),
      });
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
          <Button variant="brand" size="sm" onClick={() => setDecisao("aprovar")}>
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
