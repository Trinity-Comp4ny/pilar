import { useEffect, useRef, useState } from "react";
import { addDays, format } from "date-fns";
import { toast } from "sonner";
import { perguntarEsforco } from "@/components/pesquisas/perguntarEsforco";
import {
  useCreateProposta,
  usePropostaDisciplinas,
  useSalvarPropostaDisciplinas,
  useUpdateProposta,
  type Proposta,
  type PropostaInsert,
} from "@/hooks/usePropostas";
import { usePermissions } from "@/hooks/usePermissions";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { formatDecimal } from "@/lib/format";
import { calcDisciplinasTotais, valorDivergeDaSoma, type DisciplinaLinha } from "../lib/disciplinasCalc";
import { linhaGravada, paraGravar, prazoTotal } from "../lib/escopo";
import { emptyForm, suggestNextCodigo } from "../lib/propostaForm";
import type { AmbienteConferido } from "@/lib/ambientesDoCliente";
import { useProjetoLido, useSalvarProjetoLido } from "./useProjetoLido";
import { useSimulacaoMargem } from "./useSimulacaoMargem";

/**
 * Estado da proposta em edição na página: campos, escopo por disciplina, margem e gravação.
 * `proposta` é nula em "Nova proposta"; o rascunho nasce no primeiro salvar.
 */
export function usePropostaFormulario(proposta: Proposta | null, todas: Proposta[]) {
  const createProposta = useCreateProposta();
  const updateProposta = useUpdateProposta();
  const salvarDisciplinas = useSalvarPropostaDisciplinas();
  const salvarProjeto = useSalvarProjetoLido();
  const { can } = usePermissions();
  const margem = useSimulacaoMargem(can("financeiro")); // SPEC 168: só quem vê o financeiro

  const [form, setForm] = useState<PropostaInsert>(emptyForm);
  const [vinculoTipo, setVinculoTipo] = useState<"cliente" | "lead">("cliente");
  const [valorDisplay, setValorDisplay] = useState("");
  const [linhas, setLinhas] = useState<DisciplinaLinha[]>([]);
  // Proposta nova nasce com o código sugerido, que acompanha a lista até o usuário digitar.
  const [codigoAutomatico, setCodigoAutomatico] = useState(true);
  const [criadaId, setCriadaId] = useState<string | null>(null);

  const id = proposta?.id ?? criadaId;

  // Cada proposta é carregada no formulário uma vez, sem sobrescrever o que está sendo editado.
  const carregada = useRef<string | null>(null);
  useEffect(() => {
    if (!proposta || carregada.current === proposta.id) return;
    carregada.current = proposta.id;
    setCodigoAutomatico(false);
    setForm({
      titulo: proposta.titulo,
      codigo: proposta.codigo || "",
      tipo: proposta.tipo === "obra" ? "obra" : "projeto",
      area_m2: proposta.area_m2 ?? undefined,
      localizacao: proposta.localizacao || "",
      valor_proposto: proposta.valor_proposto ?? undefined,
      prazo_estimado_dias: proposta.prazo_estimado_dias ?? undefined,
      observacao: proposta.observacao || "",
      validade: proposta.validade || undefined,
      cliente_id: proposta.cliente_id || undefined,
      lead_id: proposta.lead_id || undefined,
      fluxo_id: proposta.fluxo_id ?? null,
      revisao_extra_hora: proposta.revisao_extra_hora ?? null,
      revisao_extra_prancha: proposta.revisao_extra_prancha ?? null,
    });
    setVinculoTipo(proposta.lead_id ? "lead" : "cliente");
    const valorCampo = margem.hidratar(proposta.dados_simulacao, proposta.valor_proposto);
    setValorDisplay(valorCampo ? formatDecimal(valorCampo) : "");
  }, [proposta, margem]);

  const disciplinas = usePropostaDisciplinas(id);
  const linhasDe = useRef<string | null>(null);
  useEffect(() => {
    if (!id || linhasDe.current === id || !disciplinas.isFetched) return;
    linhasDe.current = id;
    const gravadas = (disciplinas.data ?? []).map(linhaGravada);
    setLinhas(gravadas);
    // Prazo igual ao calculado continua acompanhando as disciplinas.
    setForm((f) => (f.prazo_estimado_dias === prazoTotal(gravadas) ? { ...f, prazo_estimado_dias: undefined } : f));
  }, [id, disciplinas.isFetched, disciplinas.data]);

  // Ambientes do projeto do cliente (SPEC 210): os desta edição valem até salvar; antes disso, os gravados.
  const projetoGravado = useProjetoLido(id);
  const [ambientesNovos, setAmbientesNovos] = useState<AmbienteConferido[] | null>(null);
  const ambientes = ambientesNovos ?? projetoGravado.data ?? [];

  const totais = calcDisciplinasTotais(linhas);
  // Obra não tem horas por disciplina: o custo vem do campo "Custo previsto".
  const custo = form.tipo === "obra" ? margem.custoManual : totais.totalCusto;
  const valorDigitado = parseCurrencyString(valorDisplay);
  const valorTotal = valorDigitado || totais.totalValor;
  const prazoCalculado = prazoTotal(linhas);
  const prazo = form.prazo_estimado_dias ?? (prazoCalculado || undefined);
  const codigo = codigoAutomatico ? suggestNextCodigo(todas) : form.codigo || "";

  const salvar = (depois: (id: string) => void) => {
    if (!form.titulo.trim()) {
      toast.error("Título é obrigatório");
      return;
    }
    // Linha vazia é rascunho descartável; linha com conteúdo e sem nome não pode sumir ao salvar.
    const semNome = linhas.some(
      (l) =>
        !l.disciplina.trim() &&
        (l.horas_estimadas !== 0 || l.custo_hora !== 0 || l.valor_venda !== 0 || !!l.entregaveis || !!l.prazo_dias)
    );
    if (semNome) {
      toast.error("Preencha a descrição das linhas com valores ou remova essas linhas.");
      return;
    }
    const gravar = linhas.filter((l) => l.disciplina.trim() !== "").map(paraGravar);
    const { valorProposto, extra } = margem.aplicar(valorTotal || undefined, custo);
    const payload = {
      ...form,
      codigo,
      prazo_estimado_dias: prazo,
      valor_proposto: valorProposto,
      ...extra,
    };

    const gravarProjeto = (propostaId: string, fim: () => void) => {
      if (!ambientesNovos) return fim();
      salvarProjeto.mutate(
        { propostaId, ambientes: ambientesNovos },
        {
          onSuccess: () => {
            setAmbientesNovos(null);
            fim();
          },
          onError: () => {
            toast.error("Proposta salva, mas houve erro ao salvar os ambientes do projeto");
            fim();
          },
        }
      );
    };
    const gravarLinhas = (propostaId: string, aoFim: () => void) => {
      const fim = () => gravarProjeto(propostaId, aoFim);
      if (gravar.length === 0 && !id) return fim();
      salvarDisciplinas.mutate(
        { propostaId, disciplinas: gravar },
        {
          onSuccess: fim,
          onError: () => {
            toast.error("Proposta salva, mas houve erro ao salvar as disciplinas");
            fim();
          },
        }
      );
    };

    if (id) {
      updateProposta.mutate(
        { id, ...payload },
        {
          onSuccess: () =>
            gravarLinhas(id, () => {
              toast.success("Proposta atualizada");
              depois(id);
            }),
          onError: () => toast.error("Erro ao atualizar"),
        }
      );
      return;
    }
    // Validade padrão: 30 dias a partir de hoje (data local, não UTC).
    createProposta.mutate(
      { ...payload, validade: form.validade || format(addDays(new Date(), 30), "yyyy-MM-dd") },
      {
        onSuccess: (nova) => {
          carregada.current = nova.id;
          linhasDe.current = nova.id;
          setCriadaId(nova.id);
          setCodigoAutomatico(false);
          setForm((f) => ({ ...f, codigo, validade: nova.validade ?? f.validade }));
          gravarLinhas(nova.id, () => {
            void perguntarEsforco("proposta");
            toast.success("Proposta criada");
            depois(nova.id);
          });
        },
        onError: () => toast.error("Erro ao criar"),
      }
    );
  };

  return {
    id,
    form,
    setForm,
    codigo,
    vinculoTipo,
    setVinculoTipo,
    valorDisplay,
    setValorDisplay,
    valorDigitado,
    valorTotal,
    totais,
    diverge: valorDivergeDaSoma(valorDigitado, totais.totalValor),
    linhas,
    setLinhas,
    ambientes,
    setAmbientes: setAmbientesNovos,
    prazo,
    prazoCalculado,
    margem,
    custo,
    salvar,
    salvando:
      createProposta.isPending || updateProposta.isPending || salvarDisciplinas.isPending || salvarProjeto.isPending,
  };
}

export type PropostaFormulario = ReturnType<typeof usePropostaFormulario>;
