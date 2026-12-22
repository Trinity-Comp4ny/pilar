import { format } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { useContasOpcoes } from "@/hooks/useContasOpcoes";
import { avisarFalhaAnexos, enviarAnexos } from "../hooks/useLancamentoAnexos";
import type { AnexoPendente } from "../lib/anexos";
import { AnexosCampo } from "./AnexosCampo";
import { isPaidStatus } from "./lancamentosRows";

type Alvo = { l: Lancamento; novoStatus: string } | Lancamento[];

/** Confirmou sem querer: o aviso fica na tela tempo de ler e voltar atrás. */
const TEMPO_PARA_DESFAZER = 8000;

const semContaNemCartao = (l: Lancamento) =>
  l.tipo !== "transferencia" && !isPaidStatus(l) && !l.conta_id && !l.cartao_id;

/**
 * Registrar pagamento/recebimento: um diálogo só para a linha, o lote, o swipe do
 * celular e o painel de detalhe. Pede a data REAL (não precisa ser hoje: cartão
 * debitado semanas antes de alguém marcar) e, para quem não tem conta nem cartão, a
 * conta de onde saiu/entrou o dinheiro. Sem ela o saldo da conta não bate com o banco
 * (diagnóstico 2026-11-07, B7).
 */
export function useRegistrarPagamento({ onDone }: { onDone: () => void }) {
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [aoConcluirLote, setAoConcluirLote] = useState<(() => void) | null>(null);
  const [data, setData] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [conta, setConta] = useState("");
  const [anexos, setAnexos] = useState<AnexoPendente[]>([]);
  const [salvando, setSalvando] = useState(false);

  const linhas = alvo === null ? [] : Array.isArray(alvo) ? alvo : [alvo.l];
  const semConta = linhas.filter(semContaNemCartao);
  const precisaConta = semConta.length > 0;
  const contas = useContasOpcoes(precisaConta);

  const abrir = (pedido: Alvo, aoConcluir?: () => void) => {
    // Compra no cartão se paga junto com a fatura (Carteira): baixar aqui descontaria duas vezes.
    const lista = Array.isArray(pedido) ? pedido : [pedido.l];
    const semFatura = lista.filter((l) => !l.fatura_id || isPaidStatus(l));
    if (semFatura.length < lista.length) {
      toast.info(
        semFatura.length === 0 ? "Compra no cartão se paga pela fatura" : "As compras no cartão ficaram de fora",
        { description: "Registre o pagamento da fatura em Carteira. As compras dela são baixadas juntas." }
      );
      if (semFatura.length === 0) return;
    }
    const novo = Array.isArray(pedido) ? semFatura : pedido;
    setAnexos([]);
    setData(format(new Date(), "yyyy-MM-dd"));
    setConta("");
    setAoConcluirLote(() => aoConcluir ?? null);
    setAlvo(novo);
  };

  /** Volta cada lançamento ao que era: situação, sem data e, se a conta veio do diálogo, sem conta. */
  const desfazer = async (rows: Lancamento[]) => {
    const results = await Promise.all(
      rows.map((l) => {
        const receita = l.tipo === "receita";
        const payload = {
          status: l.status,
          [receita ? "data_recebimento" : "data_pagamento"]: null,
          ...(semContaNemCartao(l) ? { conta_id: null } : {}),
        };
        return supabase
          .from(receita ? "receitas" : "despesas")
          .update(payload as never)
          .eq("id", l.id) as unknown as PromiseLike<{ error: unknown }>;
      })
    );
    const erro = results.find((r) => r.error)?.error;
    if (erro) {
      toast.error("Não foi possível desfazer", {
        description: getSafeErrorMessage(erro, "Tente de novo em instantes."),
      });
    } else {
      toast.success(rows.length === 1 ? "Pagamento desfeito" : `${rows.length} pagamentos desfeitos`);
    }
    onDone();
  };

  const avisar = (titulo: string, rows: Lancamento[]) =>
    toast.success(titulo, {
      duration: TEMPO_PARA_DESFAZER,
      action: { label: "Desfazer", onClick: () => void desfazer(rows) },
    });

  const gravarLote = async (rows: Lancamento[]): Promise<boolean> => {
    const abertos = rows.filter((l) => !isPaidStatus(l) && l.tipo !== "transferencia");
    // Quem já tem conta (ou cartão) mantém a sua; quem não tem recebe a escolhida.
    const grupos: Array<{ tabela: "receitas" | "despesas"; ids: string[]; payload: Record<string, unknown> }> = [];
    for (const tipo of ["receita", "despesa"] as const) {
      const tabela = tipo === "receita" ? "receitas" : "despesas";
      const base =
        tipo === "receita" ? { status: "Recebido", data_recebimento: data } : { status: "Pago", data_pagamento: data };
      const doTipo = abertos.filter((l) => l.tipo === tipo);
      const comConta = doTipo.filter((l) => !semContaNemCartao(l)).map((l) => l.id);
      const semContaIds = doTipo.filter(semContaNemCartao).map((l) => l.id);
      if (comConta.length) grupos.push({ tabela, ids: comConta, payload: base });
      if (semContaIds.length) grupos.push({ tabela, ids: semContaIds, payload: { ...base, conta_id: conta } });
    }
    if (!grupos.length) {
      toast.info("Nada a marcar — já efetivados");
      return true;
    }
    const results = await Promise.all(
      grupos.map(
        (g) =>
          supabase
            .from(g.tabela)
            .update(g.payload as never)
            .in("id", g.ids) as unknown as PromiseLike<{ error: unknown }>
      )
    );
    if (results.some((r) => r.error)) {
      toast.error("Falha em alguns registros");
      return false;
    }
    avisar(`${abertos.length} marcado(s) como pago/recebido`, abertos);
    return true;
  };

  const gravarUm = async ({ l, novoStatus }: { l: Lancamento; novoStatus: string }): Promise<boolean> => {
    const table = l.tipo === "receita" ? "receitas" : "despesas";
    const dataField = l.tipo === "receita" ? "data_recebimento" : "data_pagamento";
    const normalized = l.tipo === "receita" && novoStatus === "Recebida" ? "Recebido" : novoStatus;
    const payload: Record<string, unknown> = { status: normalized, [dataField]: data };
    if (semContaNemCartao(l)) payload.conta_id = conta;
    const { error } = await supabase
      .from(table)
      .update(payload as never)
      .eq("id", l.id);
    if (error) {
      toast.error("Não foi possível atualizar o status", {
        description: getSafeErrorMessage(error, "Tente de novo em instantes."),
      });
      return false;
    }
    avisarFalhaAnexos(
      await enviarAnexos(
        { tipo: l.tipo === "receita" ? "receita" : "despesa", id: l.id, grupoParcela: l.grupo_parcela },
        anexos
      )
    );
    const titulo = l.tipo === "receita" ? "Recebimento registrado" : "Pagamento registrado";
    // Já estava efetivado e só mudou a data: não há "aberto" para onde voltar.
    if (isPaidStatus(l)) toast.success(titulo);
    else avisar(titulo, [l]);
    return true;
  };

  const confirmar = async () => {
    if (!alvo) return;
    if (precisaConta && !conta) {
      toast.error("Escolha a conta", {
        description: "Informe de qual conta saiu ou em qual entrou o dinheiro, para o saldo bater com o banco.",
      });
      return;
    }
    setSalvando(true);
    const ok = await (Array.isArray(alvo) ? gravarLote(alvo) : gravarUm(alvo)).finally(() => setSalvando(false));
    if (!ok) return;
    if (Array.isArray(alvo)) aoConcluirLote?.();
    setAlvo(null);
    onDone();
  };

  const dialog = (
    <FormDialog
      open={alvo !== null}
      onOpenChange={(v) => !v && setAlvo(null)}
      title={
        Array.isArray(alvo)
          ? `Marcar ${alvo.length} lançamento(s) como pago/recebido`
          : alvo?.l.tipo === "receita"
            ? "Registrar recebimento"
            : "Registrar pagamento"
      }
      description="Use a data em que o dinheiro entrou ou saiu da conta. Dá para reverter depois."
      size="sm"
      onSubmit={confirmar}
      submitLabel="Confirmar"
      isPending={salvando}
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>Data</Label>
          <DatePicker value={data} onChange={setData} />
        </div>
        {precisaConta && (
          <div className="space-y-1.5">
            <Label htmlFor="conta-pagamento">Conta *</Label>
            <Select value={conta} onValueChange={setConta}>
              <SelectTrigger id="conta-pagamento" aria-label="Conta">
                <SelectValue placeholder="De qual conta saiu / em qual entrou" />
              </SelectTrigger>
              <SelectContent>
                {contas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {Array.isArray(alvo) && semConta.length < linhas.length && (
              <p className="text-xs text-muted-foreground">
                Vale só para os {semConta.length} sem conta; os demais mantêm a conta que já têm.
              </p>
            )}
          </div>
        )}
        {alvo !== null && !Array.isArray(alvo) && (
          <AnexosCampo value={anexos} onChange={setAnexos} pago disabled={salvando} />
        )}
      </div>
    </FormDialog>
  );

  return { abrir, dialog };
}
