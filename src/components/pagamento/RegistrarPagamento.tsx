import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/safeError";
import { softDelete } from "@/lib/softDelete";
import { useContasOpcoes } from "@/hooks/useContasOpcoes";
import { avisarFalhaAnexos, enviarAnexos } from "@/hooks/useLancamentoAnexos";
import type { AnexoPendente } from "@/lib/anexosLancamento";
import { calcularPagamento, isPaidStatus, valoresIniciais, type ValoresPagamento } from "@/lib/pagamento";
import { AnexosCampo } from "@/components/pagamento/AnexosCampo";
import { CamposPagamento } from "./CamposPagamento";

/** O mínimo para registrar: a aba Pagamentos do projeto usa o mesmo diálogo sem ter o lançamento inteiro. */
type Pagavel = {
  id: string;
  tipo: "receita" | "despesa" | "transferencia";
  valor: number;
  status: string;
  conta_id: string | null;
  cartao_id: string | null;
  grupo_parcela: string | null;
  fatura_id?: string | null;
  maquininha_taxa_pct?: number | null;
  taxa_de_receita_id?: string | null;
};
/** `data`: o dia que o cliente informou no comprovante; sem ela, hoje. */
type Alvo = { l: Pagavel; novoStatus: string; data?: string } | Pagavel[];

/** Confirmou sem querer: o aviso fica na tela tempo de ler e voltar atrás. */
const TEMPO_PARA_DESFAZER = 8000;

const semContaNemCartao = (l: Pagavel) => l.tipo !== "transferencia" && !isPaidStatus(l) && !l.conta_id && !l.cartao_id;

/** Título em aberto fora do cartão: aceita parte do valor, juros, multa e desconto. */
const aceitaParcial = (l: Pagavel) => l.tipo !== "transferencia" && !isPaidStatus(l) && !l.cartao_id;

/**
 * Registrar pagamento/recebimento: um diálogo só para a linha, o lote, o swipe do
 * celular e o painel de detalhe. Pede a data REAL (não precisa ser hoje: cartão
 * debitado semanas antes de alguém marcar) e, para quem não tem conta nem cartão, a
 * conta de onde saiu/entrou o dinheiro. Sem ela o saldo da conta não bate com o banco
 * (diagnóstico 2026-11-07, B7). Um título sozinho aceita pagamento parcial (SPEC 204).
 */
export function useRegistrarPagamento({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [valores, setValores] = useState<ValoresPagamento>(valoresIniciais(0));
  const [aoConcluirLote, setAoConcluirLote] = useState<(() => void) | null>(null);
  const [data, setData] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [conta, setConta] = useState("");
  const [anexos, setAnexos] = useState<AnexoPendente[]>([]);
  const [salvando, setSalvando] = useState(false);

  const linhas = alvo === null ? [] : Array.isArray(alvo) ? alvo : [alvo.l];
  const semConta = linhas.filter(semContaNemCartao);
  const titulo = alvo && !Array.isArray(alvo) && aceitaParcial(alvo.l) ? alvo.l : null;
  const precisaConta = semConta.length > 0 || titulo !== null;
  const contas = useContasOpcoes(precisaConta);

  const abrir = (pedido: Alvo, aoConcluir?: () => void) => {
    // Compra no cartão se paga junto com a fatura (Carteira): baixar aqui descontaria duas vezes.
    const pedidas = Array.isArray(pedido) ? pedido : [pedido.l];
    // A taxa do cartão é paga pelo banco de dados quando a venda é recebida.
    const lista = pedidas.filter((l) => !l.taxa_de_receita_id);
    if (lista.length === 0) {
      toast.info("A taxa do cartão é paga junto com a venda", { description: "Registre o recebimento da receita." });
      return;
    }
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
    setData((!Array.isArray(novo) && novo.data) || format(new Date(), "yyyy-MM-dd"));
    setConta(Array.isArray(novo) ? "" : (novo.l.conta_id ?? ""));
    setValores(valoresIniciais(Array.isArray(novo) ? 0 : novo.l.valor));
    setAoConcluirLote(() => aoConcluir ?? null);
    setAlvo(novo);
  };

  /** Volta cada lançamento ao que era: situação, sem data e, se a conta veio do diálogo, sem conta. */
  const desfazer = async (rows: Pagavel[]) => {
    const results = await Promise.all(
      rows.map((l) => {
        const receita = l.tipo === "receita";
        const payload = {
          status: l.status,
          [receita ? "data_recebimento" : "data_pagamento"]: null,
          ...(semContaNemCartao(l) || rows.length === 1 ? { conta_id: l.conta_id } : {}),
        };
        return supabase
          .from(receita ? "receitas" : "despesas")
          .update(payload as never)
          .eq("id", l.id) as unknown as PromiseLike<{ error: unknown }>;
      })
    );
    avisarDesfeito(results.find((r) => r.error)?.error, rows.length);
  };

  const avisarDesfeito = (erro: unknown, quantos: number) => {
    if (erro) {
      toast.error("Não foi possível desfazer", {
        description: getSafeErrorMessage(erro, "Tente de novo em instantes."),
      });
    } else {
      toast.success(quantos === 1 ? "Pagamento desfeito" : `${quantos} pagamentos desfeitos`);
    }
    concluir();
  };

  const concluir = () => {
    void qc.invalidateQueries({ queryKey: ["pagamentos-do-titulo"] });
    // Receber também encerra a conferência do comprovante enviado pelo portal (SPEC 203).
    void qc.invalidateQueries({ queryKey: ["pagamentos-informados"] });
    onDone();
  };

  const avisar = (texto: string, aoDesfazer: () => Promise<void>) =>
    toast.success(texto, {
      duration: TEMPO_PARA_DESFAZER,
      action: { label: "Desfazer", onClick: () => void aoDesfazer() },
    });

  const gravarTitulo = async (l: Pagavel): Promise<boolean> => {
    const receita = l.tipo === "receita";
    const c = calcularPagamento(l.valor, valores);
    if (c.erro) {
      toast.error("Confira o valor", { description: c.erro });
      return false;
    }
    const { data: pago, error } = await supabase.rpc("rpc_registrar_pagamento", {
      p_tipo: l.tipo,
      p_id: l.id,
      p_data: data,
      p_principal: c.principal,
      p_conta: conta,
      p_juros: c.juros,
      p_multa: c.multa,
      p_desconto: c.desconto,
      p_saldo: l.valor,
    });
    if (error) {
      toast.error(receita ? "Não foi possível registrar o recebimento" : "Não foi possível registrar o pagamento", {
        description: getSafeErrorMessage(error, "Atualize a tela, confira o valor e tente de novo."),
      });
      return false;
    }
    // O comprovante fica no pagamento que ele comprova, não no título.
    avisarFalhaAnexos(
      await enviarAnexos({ tipo: receita ? "receita" : "despesa", id: pago, grupoParcela: l.grupo_parcela }, anexos)
    );
    const parcial = pago !== l.id;
    avisar(
      `${receita ? "Recebimento" : "Pagamento"} ${parcial ? "parcial registrado" : "registrado"}`,
      parcial
        ? async () => avisarDesfeito(await softDelete(receita ? "receitas" : "despesas", pago), 1)
        : () => desfazer([l])
    );
    return true;
  };

  const gravarLote = async (rows: Pagavel[]): Promise<boolean> => {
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
    avisar(`${abertos.length} marcado(s) como pago/recebido`, () => desfazer(abertos));
    return true;
  };

  const gravarUm = async ({ l, novoStatus }: { l: Pagavel; novoStatus: string }): Promise<boolean> => {
    if (aceitaParcial(l)) return gravarTitulo(l);
    const table = l.tipo === "receita" ? "receitas" : "despesas";
    const dataField = l.tipo === "receita" ? "data_recebimento" : "data_pagamento";
    const normalized = l.tipo === "receita" && novoStatus === "Recebida" ? "Recebido" : novoStatus;
    const payload: Record<string, unknown> = { status: normalized, [dataField]: data };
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
    const texto = l.tipo === "receita" ? "Recebimento registrado" : "Pagamento registrado";
    // Já estava efetivado e só mudou a data: não há "aberto" para onde voltar.
    if (isPaidStatus(l)) toast.success(texto);
    else avisar(texto, () => desfazer([l]));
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
    concluir();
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
        {titulo && (
          <CamposPagamento
            key={titulo.id}
            saldo={titulo.valor}
            receita={titulo.tipo === "receita"}
            taxaPct={titulo.maquininha_taxa_pct ?? 0}
            value={valores}
            onChange={setValores}
          />
        )}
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
