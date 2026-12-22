import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, QrCode } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { formatCurrency } from "@/lib/format";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { CampoCriavel } from "@/components/forms/CampoCriavel";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { useCadastroRapido } from "@/hooks/useCadastroRapido";
import { useChecagemDuplicata } from "../hooks/useChecagemDuplicata";
import { TIPO_CHAVE_PIX_LABEL } from "@/lib/pixUtils";
import { useFinanceAuxData } from "../hooks/useFinanceAuxData";
import { defaultValues, rateiosValidos, schema, type FormData, type FormInput } from "../lib/lancamentoFormSchema";
import { clienteDoProjeto, projetoContinuaValido, projetosDoCliente } from "../lib/vinculoClienteProjeto";
import type { Lancamento, TipoLancamento } from "../hooks/useLancamentosUnified";
import { CampoRecorrencia } from "./CampoRecorrencia";
import { LerComprovante } from "./LerComprovante";
import type { ComprovanteLido } from "../hooks/useLerComprovante";
import { CampoRateio } from "./CampoRateio";
import { AnexosCampo } from "@/components/pagamento/AnexosCampo";
import { TipoLancamentoChips, type NovoLancamentoEscolha } from "./TipoLancamentoChips";
import { registrarLancamentoCriado } from "../lib/lancamentoCriado";
import { faturaDaCompra } from "../lib/faturaDaCompra";
import type { AnexoPendente } from "@/lib/anexosLancamento";
import { avisarFalhaAnexos, enviarAnexos } from "@/hooks/useLancamentoAnexos";
import type { Json } from "@/integrations/supabase/types";
import { montarLinhasNovas, statusEmAberto } from "../lib/lancamentoLinhas";

// O form guarda Date; o DatePicker fala ISO (yyyy-MM-dd). Meio-dia evita virar o dia no fuso.
const paraIso = (d: Date | undefined) => (d ? format(d, "yyyy-MM-dd") : undefined);
const deIso = (iso: string) => new Date(`${iso}T12:00:00`);

export interface LancamentoFormDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  tipo: TipoLancamento;
  lancamento?: Lancamento | null;
  onSaved: () => void;
  /** Em "novo": mostra as abas de tipo e avisa a troca (quem abre decide o que montar). */
  onTipoChange?: (tipo: NovoLancamentoEscolha) => void;
}

export function LancamentoFormDialog({
  open,
  onOpenChange,
  tipo,
  lancamento,
  onSaved,
  onTipoChange,
}: LancamentoFormDialogProps) {
  const isEdit = !!lancamento;
  const isReceita = tipo === "receita";
  const aux = useFinanceAuxData(tipo as "receita" | "despesa");
  const criarCategoria = useCadastroRapido(isReceita ? "categoria_receita" : "categoria_despesa");
  const criarCentro = useCadastroRapido("centro_custo");
  const criarFornecedor = useCadastroRapido("fornecedor");
  const criarCliente = useCadastroRapido("cliente");
  // Em edição só é seguro mostrar/gravar a recorrência quando o `lancamento` já traz o valor real (get_lancamentos_pagina
  // devolve a coluna, mas um `Lancamento` montado à mão por fora do RPC pode não
  // trazer) — senão o form mostraria "desligado" e apagaria um valor real ao salvar.
  const recorrenteApplicable = !isEdit || (lancamento?.recorrente != null && !lancamento.grupo_parcela);

  const form = useForm<FormInput, unknown, FormData>({
    resolver: zodResolver(schema),
    defaultValues: defaultValues(tipo),
  });

  const [saving, setSaving] = useState(false);
  // Já estava aberto na última rodada do efeito de reset: distingue "abrir" de "trocar de tipo".
  const jaEstavaAberto = useRef(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [rateios, setRateios] = useState<{ centro_custo_id: string; percentual: string }[]>([]);
  const [rateioOn, setRateioOn] = useState(false);
  const [anexos, setAnexos] = useState<AnexoPendente[]>([]);

  const erros = form.formState.errors;
  // No modo cartão o campo Conta some: o erro "efetivado sem conta" (path contaId) aparece no cartão.
  const erroCartao = erros.cartaoId ?? erros.contaId;
  const formaPagamento = form.watch("formaPagamento");
  const isCartaoPayment = formaPagamento === "Cartão de Crédito" || formaPagamento === "Cartão de Débito";
  const tipoCartaoFiltro = formaPagamento === "Cartão de Débito" ? "debito" : "credito";
  const cartoesFiltrados = isCartaoPayment ? aux.cartoes.filter((c) => c.tipo === tipoCartaoFiltro) : aux.cartoes;

  // Campos de "Mais detalhes" ficam recolhidos: um erro neles abre a seção para a pessoa ver.
  const temErroEscondido = Boolean(
    erros.parcelas || erros.formaPagamento || erros.clienteId || erros.fornecedorId || erros.status
  );
  useEffect(() => {
    if (temErroEscondido) setAdvancedOpen(true);
  }, [temErroEscondido]);

  useEffect(() => {
    if (isCartaoPayment) {
      form.setValue("contaId", "");
      // Compra no crédito fica em aberto até a fatura ser paga.
      if (!isEdit && !isReceita && formaPagamento === "Cartão de Crédito") form.setValue("status", "Pendente");
    } else {
      form.setValue("cartaoId", "");
    }
  }, [isCartaoPayment, formaPagamento, isEdit, isReceita, form]);

  useEffect(() => {
    if (!open) {
      jaEstavaAberto.current = false;
      return;
    }
    if (!jaEstavaAberto.current) setAnexos([]);
    if (lancamento) {
      form.reset({
        descricao: lancamento.descricao,
        valorTotal: formatCurrency(lancamento.valor),
        dataVencimento: lancamento.data_vencimento ? new Date(lancamento.data_vencimento + "T12:00:00") : new Date(),
        // "Atrasado" não é escolha do usuário: é Pendente com vencimento passado. O
        // select só oferece Pendente/Pago; ao salvar, statusEmAberto recalcula.
        status:
          lancamento.status === "Recebido"
            ? "Recebida"
            : lancamento.status === "Atrasado"
              ? "Pendente"
              : lancamento.status,
        formaPagamento: lancamento.forma_pagamento ?? "",
        parcelas: "1",
        categoriaId: lancamento.categoria_id ?? "",
        projetoId: lancamento.projeto_id ?? "",
        contaId: lancamento.conta_id ?? "",
        cartaoId: lancamento.cartao_id ?? "",
        clienteId: isReceita ? (lancamento.contraparte_id ?? "") : "",
        fornecedorId: !isReceita ? (lancamento.contraparte_id ?? "") : "",
        centroCustoId: lancamento.centro_custo_id ?? "",
        dataCompetencia: lancamento.data_competencia ? new Date(lancamento.data_competencia + "T12:00:00") : undefined,
        notaFiscal: lancamento.nota_fiscal ?? "",
        observacao: lancamento.observacao ?? "",
        recorrente: lancamento.recorrente ?? false,
        periodicidade: lancamento.periodicidade ?? "mensal",
      });
      if (lancamento.categoria_id || lancamento.projeto_id || lancamento.contraparte_id) setAdvancedOpen(false);

      void (async () => {
        const { data: existingRateios } = await supabase
          .from("lancamento_rateios")
          .select("centro_custo_id, percentual")
          .eq("lancamento_id", lancamento.id)
          .eq("tipo_lancamento", tipo);
        if (existingRateios && existingRateios.length > 0) {
          setRateioOn(true);
          setRateios(
            existingRateios.map((r) => ({
              centro_custo_id: r.centro_custo_id,
              percentual: String(r.percentual),
            }))
          );
        } else {
          setRateioOn(false);
          setRateios([]);
        }
      })();
    } else {
      // Trocar a aba de tipo com o painel aberto não pode apagar o que a pessoa já digitou:
      // valor, descrição, vencimento, conta e projeto passam para o outro tipo.
      const atual = form.getValues();
      const trocouDeTipo = jaEstavaAberto.current;
      // keepFieldsRef: sem ele, o que é digitado logo após a troca some do formulário.
      form.reset(
        {
          ...defaultValues(tipo),
          ...(trocouDeTipo && {
            valorTotal: atual.valorTotal,
            descricao: atual.descricao,
            dataVencimento: atual.dataVencimento,
            contaId: atual.contaId,
            projetoId: atual.projetoId,
          }),
        },
        { keepFieldsRef: true }
      );
      if (!trocouDeTipo) setAdvancedOpen(false);
      setRateioOn(false);
      setRateios([]);
    }
    jaEstavaAberto.current = true;
  }, [open, lancamento, tipo]);

  const persistRateio = async (lancamentoId: string, tipoLanc: TipoLancamento) => {
    const validRateios = rateiosValidos(rateioOn, rateios);
    if (validRateios.length === 0) return;
    const { error } = await supabase.rpc("rpc_lancamento_set_rateio", {
      p_lancamento_id: lancamentoId,
      p_tipo_lancamento: tipoLanc,
      p_rateios: validRateios.map((r) => ({
        centro_custo_id: r.centro_custo_id,
        percentual: Number(r.percentual),
      })),
    });
    if (error) throw error;
  };

  // O lançamento já está salvo: arquivo que não sobe vira aviso, não erro do formulário.
  const subirAnexos = async (id: string, grupoParcela: string | null) =>
    avisarFalhaAnexos(await enviarAnexos({ tipo: isReceita ? "receita" : "despesa", id, grupoParcela }, anexos));

  const save = async (data: FormData) => {
    setSaving(true);
    try {
      rateiosValidos(rateioOn, rateios); // valida antes de gravar (ver rateiosValidos)
      const numParcelas = Math.min(60, Math.max(1, parseInt(data.parcelas || "1") || 1));
      const valorNum = parseCurrencyString(data.valorTotal);

      const grupoParcela = !isEdit && numParcelas > 1 ? crypto.randomUUID() : null;
      const table = isReceita ? "receitas" : "despesas";

      const dataCompetenciaStr = data.dataCompetencia
        ? format(data.dataCompetencia, "yyyy-MM-dd")
        : format(data.dataVencimento, "yyyy-MM-dd");

      const recorrencia = recorrenteApplicable
        ? { recorrente: data.recorrente, periodicidade: data.recorrente ? data.periodicidade : null }
        : {};

      if (isEdit && lancamento) {
        const payload = isReceita
          ? {
              data_vencimento: format(data.dataVencimento, "yyyy-MM-dd"),
              // Mesma regra da despesa: a data real do recebimento não é trocada pelo
              // vencimento ao editar outro campo (diagnóstico 2026-11-07, B3).
              data_recebimento:
                data.status === "Recebida"
                  ? (lancamento.data_efetivacao ?? format(data.dataVencimento, "yyyy-MM-dd"))
                  : null,
              data_competencia: dataCompetenciaStr,
              descricao: data.descricao,
              valor: valorNum,
              status: data.status === "Recebida" ? "Recebido" : statusEmAberto(data.status, data.dataVencimento),
              forma_pagamento: data.formaPagamento || null,
              categoria_id: data.categoriaId || null,
              projeto_id: data.projetoId || null,
              conta_id: data.contaId || null,
              cliente_id: data.clienteId || null,
              centro_custo_id: data.centroCustoId || null,
              nota_fiscal: data.notaFiscal || null,
              observacao: data.observacao || null,
              ...recorrencia,
            }
          : {
              data_vencimento: format(data.dataVencimento, "yyyy-MM-dd"),
              data_pagamento:
                data.status === "Pago"
                  ? (lancamento.data_efetivacao ?? format(data.dataVencimento, "yyyy-MM-dd"))
                  : null,
              data_competencia: dataCompetenciaStr,
              descricao: data.descricao,
              valor: valorNum,
              status: statusEmAberto(data.status, data.dataVencimento),
              forma_pagamento: data.formaPagamento || null,
              categoria_id: data.categoriaId || null,
              projeto_id: data.projetoId || null,
              conta_id: data.contaId || null,
              cartao_id: data.cartaoId || null,
              fornecedor_id: data.fornecedorId || null,
              centro_custo_id: data.centroCustoId || null,
              nota_fiscal: data.notaFiscal || null,
              observacao: data.observacao || null,
              ...recorrencia,
            };
        const { error } = await supabase
          .from(table)
          .update(payload as never)
          .eq("id", lancamento.id);
        if (error) throw new Error(error.message + (error.details ? ` (${error.details})` : ""));

        await persistRateio(lancamento.id, tipo);
        await subirAnexos(lancamento.id, lancamento.grupo_parcela);
        toast.success("Lançamento atualizado");
      } else {
        const rows = montarLinhasNovas(data, {
          isReceita,
          numParcelas,
          valorNum,
          grupoParcela,
          dataCompetencia: dataCompetenciaStr,
        });
        // Linhas + rateio numa transação só (rpc_lancamentos_criar): se o rateio
        // falhar, nenhuma parcela fica gravada. empresa_id vem do servidor.
        const { data: ids, error } = await supabase.rpc("rpc_lancamentos_criar", {
          p_tipo: tipo,
          p_linhas: rows as unknown as Json,
          p_rateios: rateiosValidos(rateioOn, rateios).map((r) => ({
            centro_custo_id: r.centro_custo_id,
            percentual: Number(r.percentual),
          })),
        });
        if (error) throw new Error(error.message + (error.details ? ` (${error.details})` : ""));

        if (ids?.[0]) await subirAnexos(ids[0], grupoParcela);
        registrarLancamentoCriado(tipo, numParcelas, rateioOn);
        toast.success(isReceita ? "Receita cadastrada" : "Despesa cadastrada", {
          description: `${numParcelas} registro(s) criado(s)`,
        });
      }
      // As próximas da série aparecem já; se falhar, a rotina diária cria.
      if (recorrenteApplicable && data.recorrente) await supabase.rpc("rpc_gerar_despesas_recorrentes");
      onOpenChange(false);
      onSaved();
    } catch (e) {
      const msg = e instanceof Error ? e.message : ((e as { message?: string })?.message ?? "Erro desconhecido");
      toast.error("Erro ao salvar", { description: msg });
    } finally {
      setSaving(false);
    }
  };

  const duplicata = useChecagemDuplicata({
    isReceita,
    contrapartes: isReceita ? aux.clientes : aux.fornecedores,
    original: lancamento,
    salvar: save,
  });

  const onSubmit = form.handleSubmit((data) => duplicata.verificarESalvar(data));

  // Compra no crédito: a data é a da compra e quem vence é a fatura.
  const noCredito = !isReceita && formaPagamento === "Cartão de Crédito";
  const dataCompra = form.watch("dataVencimento");
  const cartaoEscolhido = noCredito ? aux.cartoes.find((c) => c.id === form.watch("cartaoId")) : undefined;
  const fatura = cartaoEscolhido && dataCompra ? faturaDaCompra(dataCompra, cartaoEscolhido) : null;
  const parcelado = (parseInt(form.watch("parcelas") || "1") || 1) > 1;

  const mudarData = (v: string) => {
    const antes = paraIso(form.getValues("dataVencimento"));
    // No cartão a competência é a data da compra: anda junto, senão a fatura não muda.
    if (noCredito && paraIso(form.getValues("dataCompetencia")) === antes) form.setValue("dataCompetencia", deIso(v));
    form.setValue("dataVencimento", deIso(v));
  };

  // Só preenche o que foi lido; o resto fica como a pessoa deixou.
  const aplicarComprovante = (c: ComprovanteLido, arquivo: File) => {
    if (c.valor) form.setValue("valorTotal", formatCurrency(c.valor));
    if (c.descricao) form.setValue("descricao", c.descricao);
    if (c.data) form.setValue("dataVencimento", deIso(c.data));
    if (c.categoria_id) form.setValue("categoriaId", c.categoria_id);
    if (c.fornecedor_id) form.setValue("fornecedorId", c.fornecedor_id);
    if (c.forma_pagamento) form.setValue("formaPagamento", c.forma_pagamento);
    if (c.nota_fiscal) form.setValue("notaFiscal", c.nota_fiscal);
    // Compra no crédito se paga pela fatura, então continua em aberto.
    if (c.pago && c.forma_pagamento !== "Cartão de Crédito") form.setValue("status", "Pago");
    // No crédito a data lida é a da compra, e a competência anda junto.
    if (c.data && c.forma_pagamento === "Cartão de Crédito") form.setValue("dataCompetencia", deIso(c.data));
    // A foto lida já fica guardada; "Outra foto" troca a anterior.
    const tipoAnexo = c.nota_fiscal && !c.pago ? "nota_fiscal" : "comprovante";
    setAnexos((as) => [...as.filter((a) => a.id !== "lido"), { id: "lido", arquivo, tipo: tipoAnexo }]);
    form.clearErrors();
  };

  const clienteId = form.watch("clienteId") ?? "";
  const clienteSelecionado = aux.clientes.find((c) => c.id === clienteId);
  const chavesPixCliente = clienteSelecionado?.chaves_pix ?? [];

  const statusOptions = isReceita
    ? [
        { value: "Pendente", label: "Pendente" },
        { value: "Recebida", label: "Recebida" },
      ]
    : [
        { value: "Pendente", label: "Pendente" },
        { value: "Pago", label: "Pago" },
      ];

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={
          isEdit
            ? `Editar ${isReceita ? "Receita" : "Despesa"}`
            : onTipoChange
              ? "Novo lançamento"
              : `Nova ${isReceita ? "Receita" : "Despesa"}`
        }
        description={isEdit ? "Altere os campos e salve" : "Campos obrigatórios marcados com *"}
        size="lg"
        onSubmit={onSubmit}
        isPending={saving}
        submitLabel={isEdit ? "Atualizar" : "Salvar"}
      >
        <div className="space-y-4">
          {!isEdit && onTipoChange && <TipoLancamentoChips value={tipo} onChange={onTipoChange} />}
          {!isEdit && !isReceita && (
            <LerComprovante
              onLido={aplicarComprovante}
              criarFornecedor={criarFornecedor}
              onFornecedorCriado={(id) => form.setValue("fornecedorId", id)}
            />
          )}

          <div className="space-y-1.5">
            <Label htmlFor="valorTotal">Valor total (R$) *</Label>
            <MoneyInput
              id="valorTotal"
              value={form.watch("valorTotal")}
              onChange={(v) => form.setValue("valorTotal", v)}
              className="h-14 text-center text-3xl font-bold md:text-3xl max-md:text-3xl"
            />
            {form.formState.errors.valorTotal && (
              <p className="text-xs text-destructive">{form.formState.errors.valorTotal.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <div className="space-y-1.5">
                <Label htmlFor="descricao">Descrição *</Label>
                <Input
                  id="descricao"
                  {...form.register("descricao")}
                  placeholder="Ex: Honorários projeto A"
                  className="h-9"
                />
                {form.formState.errors.descricao && (
                  <p className="text-xs text-destructive">{form.formState.errors.descricao.message}</p>
                )}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{noCredito ? "Data da compra" : "Vencimento"} *</Label>
              <DatePicker
                atalhosDePrazo
                value={paraIso(form.watch("dataVencimento"))}
                onChange={(v) => v && mudarData(v)}
                placeholder="Selecionar"
                className="h-9 text-xs"
              />
            </div>

            {isCartaoPayment && !isReceita ? (
              <div className="space-y-1.5">
                <Label>
                  {formaPagamento}
                  {form.watch("status") === "Pago" && <span className="text-destructive ml-0.5">*</span>}
                </Label>
                <Select value={form.watch("cartaoId")} onValueChange={(v) => form.setValue("cartaoId", v)}>
                  <SelectTrigger className={cn("h-9", erroCartao && "border-destructive")}>
                    <SelectValue placeholder="Selecione o cartão" />
                  </SelectTrigger>
                  <SelectContent>
                    {cartoesFiltrados.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {erroCartao && <p className="text-xs text-destructive">{erroCartao.message}</p>}
                {fatura && !lancamento?.grupo_parcela && (
                  <p className="text-xs text-muted-foreground">
                    {parcelado ? "A 1ª parcela entra" : "Entra"} na fatura de{" "}
                    {format(fatura.mes, "MMMM", { locale: ptBR })}, que vence em {format(fatura.vencimento, "dd/MM")}.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>
                  Conta
                  {(form.watch("status") === "Recebida" || form.watch("status") === "Pago") && (
                    <span className="text-destructive ml-0.5">*</span>
                  )}
                </Label>
                <Select value={form.watch("contaId")} onValueChange={(v) => form.setValue("contaId", v)}>
                  <SelectTrigger className={cn("h-9", form.formState.errors.contaId && "border-destructive")}>
                    <SelectValue placeholder="Selecione a conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {aux.contas.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {form.formState.errors.contaId && (
                  <p className="text-xs text-destructive">{form.formState.errors.contaId.message}</p>
                )}
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Projeto</Label>
              <Select
                value={form.watch("projetoId")}
                onValueChange={(v) => {
                  form.setValue("projetoId", v);
                  const dono = isReceita ? clienteDoProjeto(aux.projetos, v) : null;
                  if (dono) form.setValue("clienteId", dono);
                }}
              >
                <SelectTrigger aria-label="Projeto" className="h-9">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {(isReceita ? projetosDoCliente(aux.projetos, clienteId, form.watch("projetoId")) : aux.projetos).map(
                    (p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nome}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <CampoCriavel
                ariaLabel="Categoria"
                comoNovo={isReceita ? "categoria de receita" : "categoria de despesa"}
                value={form.watch("categoriaId") ?? ""}
                onChange={(v) => form.setValue("categoriaId", v)}
                opcoes={aux.categorias}
                criar={criarCategoria}
                semVinculo="Sem categoria"
              />
            </div>
          </div>

          <AnexosCampo
            value={anexos}
            onChange={setAnexos}
            pago={form.watch("status") === "Recebida" || form.watch("status") === "Pago"}
            disabled={saving}
          />
        </div>

        {/* Seção avançada colapsável */}
        <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            >
              <span className="font-medium">Mais detalhes</span>
              <ChevronDown className={cn("h-4 w-4 transition-transform", advancedOpen && "rotate-180")} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="pb-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {isReceita ? (
                <div className="space-y-1.5">
                  <Label>Cliente (pagante)</Label>
                  <CampoCriavel
                    ariaLabel="Cliente (pagante)"
                    comoNovo="cliente"
                    value={form.watch("clienteId") ?? ""}
                    onChange={(v) => {
                      form.setValue("clienteId", v);
                      if (!projetoContinuaValido(aux.projetos, form.getValues("projetoId"), v))
                        form.setValue("projetoId", "");
                    }}
                    opcoes={aux.clientes}
                    criar={criarCliente}
                    semVinculo="Sem cliente"
                  />
                  {chavesPixCliente.length > 0 && (
                    <div className="rounded-md border border-dashed px-3 py-2 space-y-1 bg-muted/30">
                      {chavesPixCliente.map((c, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs">
                          <QrCode className="h-3 w-3 shrink-0 text-muted-foreground" />
                          <span className="font-medium">{c.chave}</span>
                          <Badge variant="outline" className="text-xs h-4 px-1 ml-auto">
                            {TIPO_CHAVE_PIX_LABEL[c.tipo as keyof typeof TIPO_CHAVE_PIX_LABEL] ?? c.tipo}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>Fornecedor</Label>
                  <CampoCriavel
                    ariaLabel="Fornecedor"
                    comoNovo="fornecedor"
                    value={form.watch("fornecedorId") ?? ""}
                    onChange={(v) => form.setValue("fornecedorId", v)}
                    opcoes={aux.fornecedores}
                    criar={criarFornecedor}
                    semVinculo="Sem fornecedor"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Forma de pagamento</Label>
                <Select value={form.watch("formaPagamento")} onValueChange={(v) => form.setValue("formaPagamento", v)}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PIX">PIX</SelectItem>
                    <SelectItem value="Transferência">Transferência</SelectItem>
                    <SelectItem value="Boleto">Boleto</SelectItem>
                    <SelectItem value="Dinheiro">Dinheiro</SelectItem>
                    <SelectItem value="Cartão de Crédito">Cartão de Crédito</SelectItem>
                    <SelectItem value="Cartão de Débito">Cartão de Débito</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {!isEdit && (
                <div className="space-y-1.5">
                  <Label>Parcelas</Label>
                  <Input type="number" min="1" max="60" {...form.register("parcelas")} className="h-9" />
                  {erros.parcelas && <p className="text-xs text-destructive">{erros.parcelas.message}</p>}
                </div>
              )}

              {/* Status (S3/R14): 2 opções à vista, em chips. No crédito quem se paga é a fatura. */}
              {(!noCredito || form.watch("status") === "Pago") && (
                <div className="space-y-1.5">
                  <Label>Situação</Label>
                  <EscolhaChips
                    ariaLabel="Situação"
                    opcoes={statusOptions}
                    value={form.watch("status") ?? null}
                    onChange={(v) => form.setValue("status", v)}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Data de competência</Label>
                <DatePicker
                  value={paraIso(form.watch("dataCompetencia"))}
                  onChange={(v) => form.setValue("dataCompetencia", v ? deIso(v) : undefined)}
                  placeholder="Igual ao vencimento"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Centro de custo</Label>
                <CampoCriavel
                  ariaLabel="Centro de custo"
                  comoNovo="centro de custo"
                  value={rateioOn ? "" : (form.watch("centroCustoId") ?? "")}
                  onChange={(v) => form.setValue("centroCustoId", v)}
                  opcoes={aux.centrosCusto}
                  criar={criarCentro}
                  semVinculo="Sem centro de custo"
                  placeholder={rateioOn ? "Definido por rateio" : undefined}
                  disabled={rateioOn}
                />
              </div>

              <CampoRateio
                ligado={rateioOn}
                onLigar={setRateioOn}
                rateios={rateios}
                setRateios={setRateios}
                centrosCusto={aux.centrosCusto}
              />

              <div className="space-y-1.5">
                {/* Número da NF (antes era um Sim/Não): é o sinal mais forte de duplicata. */}
                <Label htmlFor="nota-fiscal">Nº da nota fiscal</Label>
                <Input id="nota-fiscal" {...form.register("notaFiscal")} placeholder="Ex.: 1234" className="h-9" />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label>Observação</Label>
                <Input {...form.register("observacao")} placeholder="Observações adicionais" className="h-9" />
              </div>

              {recorrenteApplicable && !parcelado && (
                <CampoRecorrencia form={form} rotulo={isReceita ? "Receita" : "Despesa"} />
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>
      </FormDialog>

      {duplicata.dialog}
    </>
  );
}
