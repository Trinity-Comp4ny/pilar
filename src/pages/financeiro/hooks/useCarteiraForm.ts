import { useState } from "react";
import { toast } from "sonner";
import { formatValorToInput } from "@/lib/currencyUtils";
import { useContasCartoesMutations, type CartaoItem, type ContaItem } from "./useContasCartoes";

type CamposConta = { nome: string; banco: string; saldoInicial: string; chavePix: string };
type CamposCartao = {
  nome: string;
  tipoCartao: "credito" | "debito";
  diaFechamento: string;
  diaVencimento: string;
  limite: string;
  contaPagamentoId: string;
};

export type ContaInicial = Partial<CamposConta>;
export type CartaoInicial = Partial<CamposCartao>;

const CONTA_VAZIA: CamposConta = { nome: "", banco: "", saldoInicial: "", chavePix: "" };
const CARTAO_VAZIO: CamposCartao = {
  nome: "",
  tipoCartao: "credito",
  diaFechamento: "",
  diaVencimento: "",
  limite: "",
  contaPagamentoId: "",
};

type Opcoes = {
  /** Já nasce aberto e preenchido (chat dos agentes). */
  conta?: ContaInicial;
  cartao?: CartaoInicial;
  aoFechar?: () => void;
  aoCriar?: (id: string) => void;
};

/** Estado e gravação dos formulários de conta e de cartão: os mesmos na Carteira e no chat. */
export function useCarteiraForm({ conta, cartao, aoFechar, aoCriar }: Opcoes = {}) {
  const { saveConta, saveCartao } = useContasCartoesMutations();

  const [contaAberta, setContaAberta] = useState(!!conta);
  const [selectedConta, setSelectedConta] = useState<ContaItem | null>(null);
  const [c, setC] = useState<CamposConta>({ ...CONTA_VAZIA, ...conta });
  const [contaErrors, setContaErrors] = useState<Record<string, boolean>>({});

  const [cartaoAberto, setCartaoAberto] = useState(!!cartao);
  const [selectedCartao, setSelectedCartao] = useState<CartaoItem | null>(null);
  const [k, setK] = useState<CamposCartao>({ ...CARTAO_VAZIO, ...cartao });

  const abrirConta = (alvo: ContaItem | null, campos: ContaInicial = {}) => {
    setSelectedConta(alvo);
    setC({ ...CONTA_VAZIA, ...campos });
    setContaErrors({});
    setContaAberta(true);
  };
  const abrirCartao = (alvo: CartaoItem | null, campos: CartaoInicial = {}) => {
    setSelectedCartao(alvo);
    setK({ ...CARTAO_VAZIO, ...campos });
    setCartaoAberto(true);
  };
  const fechar = () => {
    setContaAberta(false);
    setCartaoAberto(false);
    aoFechar?.();
  };
  const salvo = ({ isEdit, id }: { isEdit: boolean; id?: string }) => {
    if (!isEdit && id) aoCriar?.(id);
    fechar();
  };

  const salvarConta = () => {
    const errors = { nome: !c.nome, banco: !c.banco, saldoInicial: false };
    setContaErrors(errors);
    if (errors.nome || errors.banco) {
      toast.error("Campos obrigatórios", { description: "Preencha todos os campos marcados com *" });
      return;
    }
    saveConta.mutate({ selected: selectedConta, ...c }, { onSuccess: salvo });
  };

  const salvarCartao = () => {
    if (!k.nome || !k.diaFechamento || !k.diaVencimento) {
      toast.error("Campos obrigatórios", { description: "Preencha nome, fechamento e vencimento" });
      return;
    }
    saveCartao.mutate({ selected: selectedCartao, ...k }, { onSuccess: salvo });
  };

  const emConta = (campo: keyof CamposConta) => (v: string) => setC((atual) => ({ ...atual, [campo]: v }));
  const emCartao = (campo: keyof CamposCartao) => (v: string) => setK((atual) => ({ ...atual, [campo]: v }));

  return {
    conta: {
      nova: () => abrirConta(null),
      editar: (alvo: ContaItem) =>
        abrirConta(alvo, {
          nome: alvo.nome,
          banco: alvo.banco,
          chavePix: alvo.chave_pix ?? "",
          saldoInicial: formatValorToInput(alvo.saldo_inicial ?? 0),
        }),
      props: {
        open: contaAberta,
        onOpenChange: (aberto: boolean) => (aberto ? setContaAberta(true) : fechar()),
        selectedConta,
        ...c,
        setNome: emConta("nome"),
        setBanco: emConta("banco"),
        setSaldoInicial: emConta("saldoInicial"),
        setChavePix: emConta("chavePix"),
        contaErrors,
        setContaErrors,
        onSave: salvarConta,
      },
    },
    cartao: {
      /** Criado a partir de uma conta, já nasce pago por ela. */
      novo: (contaPagamentoId = "") => abrirCartao(null, { contaPagamentoId }),
      editar: (alvo: CartaoItem) =>
        abrirCartao(alvo, {
          nome: alvo.nome,
          diaFechamento: alvo.dia_fechamento.toString(),
          diaVencimento: alvo.dia_vencimento.toString(),
          limite: formatValorToInput(alvo.limite ?? 0),
          contaPagamentoId: alvo.conta_pagamento_id || "__none__",
          tipoCartao: (alvo.tipo as "credito" | "debito") ?? "credito",
        }),
      props: {
        open: cartaoAberto,
        onOpenChange: (aberto: boolean) => (aberto ? setCartaoAberto(true) : fechar()),
        selectedCartao,
        ...k,
        setNome: emCartao("nome"),
        setTipoCartao: emCartao("tipoCartao") as (v: "credito" | "debito") => void,
        setDiaFechamento: emCartao("diaFechamento"),
        setDiaVencimento: emCartao("diaVencimento"),
        setLimite: emCartao("limite"),
        setContaPagamentoId: emCartao("contaPagamentoId"),
        onSave: salvarCartao,
      },
    },
  };
}
