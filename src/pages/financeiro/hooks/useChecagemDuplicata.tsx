import { useState } from "react";
import { DuplicateWarningDialog } from "@/components/DuplicateWarningDialog";
import { checkDuplicates, type DuplicateMatch } from "@/lib/duplicateCheck";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { format } from "date-fns";
import type { FormData } from "../lib/lancamentoFormSchema";
import type { Lancamento } from "./useLancamentosUnified";

interface Opcoes {
  isReceita: boolean;
  /** Para mostrar o nome da contraparte no "Você está lançando". */
  contrapartes: { id: string; nome: string }[];
  /** Em edição: o lançamento como está gravado. */
  original?: Lancamento | null;
  /** Grava de fato (chamado direto quando não há duplicata, ou após "Salvar mesmo assim"). */
  salvar: (data: FormData) => Promise<void> | void;
}

/**
 * Checagem de duplicata ao criar ou editar um lançamento (SPEC 150, fase 2). Na edição só consulta quando
 * muda o que identifica a conta (valor, data, contraparte ou nota): corrigir a descrição não gera aviso. Consulta o
 * motor no servidor com valor da parcela, vencimento, descrição, contraparte e nota
 * fiscal; se houver parecido, segura o salvamento e abre o diálogo de comparação.
 */
export function useChecagemDuplicata({ isReceita, contrapartes, original, salvar }: Opcoes) {
  const [duplicatas, setDuplicatas] = useState<DuplicateMatch[]>([]);
  const [pendente, setPendente] = useState<FormData | null>(null);

  const contraparteDe = (d: FormData) => (isReceita ? d.clienteId : d.fornecedorId);
  const valorParcela = (d: FormData) => parseCurrencyString(d.valorTotal) / (parseInt(d.parcelas || "1") || 1);

  const mudouIdentidade = (d: FormData, o: Lancamento) =>
    Math.round(parseCurrencyString(d.valorTotal) * 100) !== Math.round(o.valor * 100) ||
    format(d.dataVencimento, "yyyy-MM-dd") !== o.data_vencimento ||
    (contraparteDe(d) || null) !== (o.contraparte_id ?? null) ||
    (d.notaFiscal || null) !== (o.nota_fiscal ?? null);

  const verificarESalvar = async (data: FormData) => {
    if (original && !mudouIdentidade(data, original)) {
      await salvar(data);
      return;
    }
    const found = await checkDuplicates({
      table: isReceita ? "receitas" : "despesas",
      descricao: data.descricao,
      valor: valorParcela(data),
      dataVencimento: data.dataVencimento,
      contraparteId: contraparteDe(data),
      notaFiscal: data.notaFiscal,
      ...(original && { excludeId: original.id, grupoParcela: original.grupo_parcela }),
    });
    if (found.length === 0) {
      await salvar(data);
      return;
    }
    setDuplicatas(found);
    setPendente(data);
  };

  const dialog = (
    <DuplicateWarningDialog
      open={pendente !== null}
      onOpenChange={(v) => !v && setPendente(null)}
      duplicates={duplicatas}
      novo={
        pendente && {
          descricao: pendente.descricao,
          valor: valorParcela(pendente),
          data: pendente.dataVencimento,
          contraparte: contrapartes.find((c) => c.id === contraparteDe(pendente))?.nome,
          notaFiscal: pendente.notaFiscal,
        }
      }
      onConfirm={() => {
        const d = pendente;
        setPendente(null);
        if (d) void salvar(d);
      }}
    />
  );

  return { verificarESalvar, dialog };
}
