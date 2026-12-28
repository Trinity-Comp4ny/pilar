import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CreditCard, ChevronRight, Receipt, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatValorToInput } from "@/lib/currencyUtils";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { useFeatureAccess } from "@/hooks/useFeatureAccess";
import { FinanceErrorState } from "../components/FinanceErrorState";
import { CarteiraContas } from "../components/CarteiraContas";
import { CarteiraCartoes } from "../components/CarteiraCartoes";
import { ContaFormDialog } from "../components/ContaFormDialog";
import { CartaoFormDialog } from "../components/CartaoFormDialog";
import { ContaDetailPanel } from "../components/ContaDetailPanel";
import { CartaoDetailPanel } from "../components/CartaoDetailPanel";
import { MaquininhaDetailPanel } from "../components/MaquininhaDetailPanel";
import { MaquininhaFormDialog } from "../components/MaquininhaFormDialog";
import { FaturasCartaoTable } from "../components/FaturasCartaoTable";
import { FaturaDetailDialog } from "../components/FaturaDetailDialog";
import { FaturaPagamentoDialog } from "../components/FaturaPagamentoDialog";
import { vencimentoRelativo } from "../components/faturaHelpers";
import {
  useContasResumo,
  useCartoesResumoDetalhado,
  useContasCartoesMutations,
  type ContaItem,
  type CartaoItem,
} from "../hooks/useContasCartoes";
import { useMaquininhas } from "@/hooks/useMaquininhas";
import type { Maquininha } from "@/lib/maquininha";
import { useCaixaDasObras } from "../hooks/useCaixaDasObras";
import { useExcluirMaquininha } from "../hooks/useMaquininhasMutations";
import { useContas, useFaturasPendentes, type Fatura } from "../hooks/useFaturas";

const EXCLUSAO = {
  conta: { rotulo: "conta", aviso: "A conta será desativada e não aparecerá mais nos lançamentos." },
  cartao: { rotulo: "cartão", aviso: "O cartão será desativado e não aparecerá mais nos lançamentos." },
  maquininha: {
    rotulo: "maquininha",
    aviso: "Ela sai das opções de novas vendas. As vendas já lançadas continuam com a taxa delas.",
  },
};

export default function Carteira() {
  const formatCurrency = useMoneyMask();
  const { canEdit } = useFeatureAccess("financeiro");
  const { canView: veObras } = useFeatureAccess("obras");
  const obrasQuery = useCaixaDasObras(veObras);
  const contasQuery = useContasResumo();
  const cartoesQuery = useCartoesResumoDetalhado();
  const faturasPendentesQuery = useFaturasPendentes();
  const { data: contasSimples = [] } = useContas();
  const { saveConta, saveCartao, deleteConta, deleteCartao } = useContasCartoesMutations();

  const contas = contasQuery.data ?? [];
  const cartoes = cartoesQuery.data ?? [];
  const faturasPendentes = faturasPendentesQuery.data ?? [];
  const { data: maquininhas = [] } = useMaquininhas();
  const excluirMaquininha = useExcluirMaquininha();
  const loading = contasQuery.isLoading || cartoesQuery.isLoading;
  const loadError = contasQuery.isError || cartoesQuery.isError;
  const reload = () => {
    void contasQuery.refetch();
    void cartoesQuery.refetch();
    void faturasPendentesQuery.refetch();
    if (veObras) void obrasQuery.refetch();
  };

  const [isNewCartaoOpen, setIsNewCartaoOpen] = useState(false);
  const [isNewContaOpen, setIsNewContaOpen] = useState(false);

  const [selectedCartao, setSelectedCartao] = useState<CartaoItem | null>(null);
  const [selectedConta, setSelectedConta] = useState<ContaItem | null>(null);

  // Pelo id: depois de editar, o painel mostra o que acabou de ser salvo.
  const [painel, setPainel] = useState<{ tipo: keyof typeof EXCLUSAO; id: string } | null>(null);
  const fecharPainel = () => setPainel(null);
  const aberto = <T extends { id: string }>(tipo: keyof typeof EXCLUSAO, lista: T[]) =>
    painel?.tipo === tipo ? lista.find((i) => i.id === painel.id) : undefined;
  const panelConta = aberto("conta", contas);
  const panelCartao = aberto("cartao", cartoes);
  const panelMaquininha = aberto("maquininha", maquininhas);
  const [maquininhaForm, setMaquininhaForm] = useState<{ aberto: boolean; alvo: Maquininha | null }>({
    aberto: false,
    alvo: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<{ type: keyof typeof EXCLUSAO; id: string; nome: string } | null>(
    null
  );

  // Fatura: detalhe + pagamento (disparados pelo overview e pelo painel do cartão)
  const [faturaDetalhe, setFaturaDetalhe] = useState<Fatura | null>(null);
  const [isFaturaDetalheOpen, setIsFaturaDetalheOpen] = useState(false);
  const [faturaPagamento, setFaturaPagamento] = useState<Fatura | null>(null);
  const [isFaturaPagamentoOpen, setIsFaturaPagamentoOpen] = useState(false);

  const openFaturaDetalhe = (fatura: Fatura) => {
    setFaturaDetalhe(fatura);
    setIsFaturaDetalheOpen(true);
  };
  const openFaturaPagamento = (fatura: Fatura) => {
    setFaturaPagamento(fatura);
    setIsFaturaPagamentoOpen(true);
  };

  // Form States
  const [nome, setNome] = useState("");
  const [banco, setBanco] = useState("");
  const [saldoInicial, setSaldoInicial] = useState("");
  const [chavePix, setChavePix] = useState("");
  const [contaErrors, setContaErrors] = useState<Record<string, boolean>>({});
  const [diaFechamento, setDiaFechamento] = useState("");
  const [diaVencimento, setDiaVencimento] = useState("");
  const [limite, setLimite] = useState("");
  const [contaPagamentoId, setContaPagamentoId] = useState("");
  const [tipoCartao, setTipoCartao] = useState<"credito" | "debito">("credito");

  const resetForm = () => {
    setNome("");
    setBanco("");
    setSaldoInicial("");
    setChavePix("");
    setContaErrors({});
    setDiaFechamento("");
    setDiaVencimento("");
    setLimite("");
    setContaPagamentoId("");
    setTipoCartao("credito");
    setSelectedConta(null);
    setSelectedCartao(null);
  };

  const handleSaveConta = () => {
    const errors = { nome: !nome, banco: !banco, saldoInicial: false };
    setContaErrors(errors);
    if (errors.nome || errors.banco) {
      toast.error("Campos obrigatórios", { description: "Preencha todos os campos marcados com *" });
      return;
    }

    saveConta.mutate(
      { selected: selectedConta, nome, banco, saldoInicial, chavePix },
      {
        onSuccess: () => {
          setIsNewContaOpen(false);
          resetForm();
        },
      }
    );
  };

  const handleSaveCartao = () => {
    if (!nome || !diaFechamento || !diaVencimento) {
      toast.error("Campos obrigatórios", { description: "Preencha nome, fechamento e vencimento" });
      return;
    }

    saveCartao.mutate(
      { selected: selectedCartao, nome, tipoCartao, diaFechamento, diaVencimento, limite, contaPagamentoId },
      {
        onSuccess: () => {
          setIsNewCartaoOpen(false);
          resetForm();
        },
      }
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const { type, id } = deleteTarget;
    setDeleteTarget(null);

    if (type === "conta") {
      deleteConta.mutate(id, { onSuccess: fecharPainel });
    } else if (type === "maquininha") {
      excluirMaquininha.mutate(id, { onSuccess: fecharPainel });
    } else {
      deleteCartao.mutate(id, { onSuccess: fecharPainel });
    }
  };

  const openEditConta = (conta: ContaItem) => {
    setSelectedConta(conta);
    setNome(conta.nome);
    setBanco(conta.banco);
    setChavePix(conta.chave_pix ?? "");
    setSaldoInicial(formatValorToInput(conta.saldo_inicial ?? 0));
    setIsNewContaOpen(true);
  };

  // Criar cartão a partir de uma conta: já vincula a conta de pagamento.
  const openNewCartaoParaConta = (conta: ContaItem) => {
    resetForm();
    setContaPagamentoId(conta.id);
    setIsNewCartaoOpen(true);
  };

  const openEditCartao = (cartao: CartaoItem) => {
    setSelectedCartao(cartao);
    setNome(cartao.nome);
    setDiaFechamento(cartao.dia_fechamento.toString());
    setDiaVencimento(cartao.dia_vencimento.toString());
    setLimite(formatValorToInput(cartao.limite ?? 0));
    setContaPagamentoId(cartao.conta_pagamento_id || "__none__");
    setTipoCartao((cartao.tipo as "credito" | "debito") ?? "credito");
    setIsNewCartaoOpen(true);
  };

  // Cartões pagos pela conta selecionada (mini-lista no painel da conta)
  const cartoesDaConta = panelConta ? cartoes.filter((c) => c.conta_pagamento_id === panelConta.id) : [];

  const alvoExclusao = EXCLUSAO[deleteTarget?.type ?? "conta"];

  return (
    <>
      {loading ? (
        <Esqueleto forma="painel" />
      ) : loadError ? (
        <Card className="flex min-h-[320px] items-center justify-center">
          <FinanceErrorState onRetry={reload} />
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <CarteiraContas
            contas={contas}
            obras={obrasQuery.data ?? []}
            obrasComErro={obrasQuery.isError}
            maquininhas={maquininhas}
            onConta={(id) => setPainel({ tipo: "conta", id })}
            onMaquininha={(id) => setPainel({ tipo: "maquininha", id })}
            adicionarConta={
              canEdit ? (
                <ContaFormDialog
                  open={isNewContaOpen}
                  onOpenChange={(open) => {
                    setIsNewContaOpen(open);
                    if (!open) resetForm();
                  }}
                  onAddClick={() => {
                    resetForm();
                    setIsNewContaOpen(true);
                  }}
                  selectedConta={selectedConta}
                  nome={nome}
                  setNome={setNome}
                  banco={banco}
                  setBanco={setBanco}
                  saldoInicial={saldoInicial}
                  setSaldoInicial={setSaldoInicial}
                  chavePix={chavePix}
                  setChavePix={setChavePix}
                  contaErrors={contaErrors}
                  setContaErrors={setContaErrors}
                  onSave={handleSaveConta}
                />
              ) : null
            }
            adicionarMaquininha={
              canEdit ? (
                <Button variant="outline" size="sm" onClick={() => setMaquininhaForm({ aberto: true, alvo: null })}>
                  <Plus className="mr-1 h-4 w-4" /> Adicionar maquininha
                </Button>
              ) : null
            }
          />
          <CarteiraCartoes
            cartoes={cartoes}
            faturas={faturasPendentes}
            faturasComErro={faturasPendentesQuery.isError}
            onCartao={(id) => setPainel({ tipo: "cartao", id })}
            onDetalhe={openFaturaDetalhe}
            onPagar={openFaturaPagamento}
            adicionar={
              canEdit ? (
                <Button
                  variant="outline"
                  size="sm"
                  data-tour="onb-novo-cartao"
                  onClick={() => {
                    resetForm();
                    setIsNewCartaoOpen(true);
                  }}
                >
                  <Plus className="mr-1 h-4 w-4" /> Adicionar cartão
                </Button>
              ) : null
            }
          />
        </div>
      )}

      <Sheet
        open={!!(panelConta || panelCartao || panelMaquininha)}
        onOpenChange={(aberto) => !aberto && fecharPainel()}
      >
        <SheetContent className="w-full overflow-y-auto pt-12 sm:max-w-xl">
          <SheetTitle className="sr-only">{(panelConta ?? panelCartao ?? panelMaquininha)?.nome}</SheetTitle>
          <SheetDescription className="sr-only">Detalhes e ações</SheetDescription>
          {panelMaquininha && (
            <MaquininhaDetailPanel
              maquininha={panelMaquininha}
              contas={contas}
              canEdit={canEdit}
              onEdit={() => setMaquininhaForm({ aberto: true, alvo: panelMaquininha })}
              onDelete={() =>
                setDeleteTarget({ type: "maquininha", id: panelMaquininha.id, nome: panelMaquininha.nome })
              }
            />
          )}
          {panelConta && (
            <div className="space-y-6">
              <ContaDetailPanel
                conta={panelConta}
                canEdit={canEdit}
                onEdit={() => openEditConta(panelConta)}
                onDelete={() => setDeleteTarget({ type: "conta", id: panelConta.id, nome: panelConta.nome })}
              />
              <div className="border-t pt-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <CreditCard className="h-4 w-4" /> Cartões pagos por esta conta
                  </h3>
                  {canEdit && (
                    <Button
                      variant="outline"
                      size="xs"
                      className="text-sm"
                      onClick={() => openNewCartaoParaConta(panelConta)}
                    >
                      <Plus className="h-4 w-4 mr-1" /> Adicionar cartão
                    </Button>
                  )}
                </div>
                {cartoesDaConta.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nenhum cartão vinculado. Adicione o primeiro para acompanhar as faturas dele.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {cartoesDaConta.map((cartao) => {
                      const fatura = faturasPendentes.find((f) => f.cartao_id === cartao.id);
                      const venc = fatura ? vencimentoRelativo(fatura.status, fatura.data_vencimento) : null;
                      return (
                        <button
                          key={cartao.id}
                          onClick={() => setPainel({ tipo: "cartao", id: cartao.id })}
                          className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 p-3 rounded-lg border text-left transition-colors hover:bg-muted/50"
                        >
                          <CreditCard className="h-4 w-4 text-muted-foreground shrink-0" />
                          <span className="text-sm font-medium flex-1 basis-3/5 truncate sm:basis-0">
                            {cartao.nome}
                          </span>
                          {venc && (
                            <span
                              className={cn(
                                "text-xs shrink-0",
                                venc.vencida ? "text-danger-mid font-medium" : "text-muted-foreground"
                              )}
                            >
                              {venc.label}
                            </span>
                          )}
                          <span className="text-sm text-muted-foreground shrink-0 tabular-nums">
                            {formatCurrency(cartao.usado)} / {formatCurrency(cartao.limite)}
                          </span>
                          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
          {panelCartao && (
            <div className="space-y-6">
              <CartaoDetailPanel
                cartao={panelCartao}
                contas={contas}
                canEdit={canEdit}
                onEdit={() => openEditCartao(panelCartao)}
                onDelete={() => setDeleteTarget({ type: "cartao", id: panelCartao.id, nome: panelCartao.nome })}
              />
              <div className="border-t pt-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-1.5">
                  <Receipt className="h-4 w-4" /> Faturas
                </h3>
                <FaturasCartaoTable
                  cartaoId={panelCartao.id}
                  onDetalhe={openFaturaDetalhe}
                  onPagar={openFaturaPagamento}
                />
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {canEdit && (
        <CartaoFormDialog
          open={isNewCartaoOpen}
          onOpenChange={(open) => {
            setIsNewCartaoOpen(open);
            if (!open) resetForm();
          }}
          selectedCartao={selectedCartao}
          contas={contas}
          nome={nome}
          setNome={setNome}
          tipoCartao={tipoCartao}
          setTipoCartao={setTipoCartao}
          diaFechamento={diaFechamento}
          setDiaFechamento={setDiaFechamento}
          diaVencimento={diaVencimento}
          setDiaVencimento={setDiaVencimento}
          limite={limite}
          setLimite={setLimite}
          contaPagamentoId={contaPagamentoId}
          setContaPagamentoId={setContaPagamentoId}
          onSave={handleSaveCartao}
        />
      )}

      {canEdit && (
        <MaquininhaFormDialog
          open={maquininhaForm.aberto}
          onOpenChange={(aberto) => setMaquininhaForm((f) => ({ ...f, aberto }))}
          maquininha={maquininhaForm.alvo}
          contas={contas}
        />
      )}

      <FaturaDetailDialog
        fatura={faturaDetalhe}
        open={isFaturaDetalheOpen}
        onOpenChange={setIsFaturaDetalheOpen}
        onPagar={(f) => {
          setIsFaturaDetalheOpen(false);
          openFaturaPagamento(f);
        }}
      />

      <FaturaPagamentoDialog
        fatura={faturaPagamento}
        contas={contasSimples}
        open={isFaturaPagamentoOpen}
        onOpenChange={setIsFaturaPagamentoOpen}
        onPaid={() => setIsFaturaDetalheOpen(false)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
        title={`Excluir ${alvoExclusao.rotulo}?`}
        itemName={deleteTarget?.nome}
        description={alvoExclusao.aviso}
        confirmText={`Excluir ${alvoExclusao.rotulo}`}
      />
    </>
  );
}
