import type { FluxoChecklistItemTemplate } from "@/types/fluxoDisciplinas";
import type { EstruturaFluxo } from "@/pages/obras/lib/fluxoObra";

/**
 * Conteúdo dos fluxos prontos do onboarding (SPEC 195). São pontos de partida: prazo típico de um
 * trabalho pequeno a médio, que o escritório ajusta em Fluxos.
 */

const tarefas = (...itens: [texto: string, dias: number][]): FluxoChecklistItemTemplate[] =>
  itens.map(([texto, duracao_dias_uteis]) => ({ texto, duracao_dias_uteis }));

/** Tarefas de cada disciplina (ou etapa, no sob medida), com a duração em dias úteis. */
export const TAREFAS_DA_ENTREGA: Record<string, FluxoChecklistItemTemplate[]> = {
  arquitetura: tarefas(
    ["Levantamento e programa de necessidades", 5],
    ["Estudo preliminar", 10],
    ["Anteprojeto", 10],
    ["Projeto executivo", 15]
  ),
  estrutural: tarefas(
    ["Análise da arquitetura e das cargas", 3],
    ["Lançamento da estrutura", 5],
    ["Dimensionamento", 10],
    ["Detalhamento e quantitativos", 10]
  ),
  instalacoes: tarefas(
    ["Levantamento de pontos e cargas", 3],
    ["Projeto hidrossanitário", 8],
    ["Projeto elétrico e de dados", 8],
    ["Compatibilização", 4]
  ),
  civil_infra: tarefas(
    ["Levantamento de dados e topografia", 5],
    ["Terraplenagem e drenagem", 10],
    ["Vias e redes", 10],
    ["Memorial e quantitativos", 5]
  ),
  geotecnia: tarefas(
    ["Programação da sondagem", 2],
    ["Sondagem e ensaios", 10],
    ["Perfil do terreno", 4],
    ["Relatório com a recomendação de fundação", 5]
  ),
  medicao: tarefas(["Agendar a visita", 1], ["Medir no local", 1], ["Conferir pontos de água e energia", 1]),
  detalhamento: tarefas(
    ["Desenho técnico", 5],
    ["Aprovação do cliente", 3],
    ["Lista de corte, material e ferragens", 2]
  ),
  producao: tarefas(
    ["Compra de material", 5],
    ["Corte e usinagem", 5],
    ["Montagem e acabamento", 8],
    ["Conferência antes da entrega", 1]
  ),
  instalacao: tarefas(["Entrega no local", 1], ["Instalação e ajustes", 4], ["Vistoria com o cliente", 1]),
};

type Servico = [nome: string, dias: number, tarefas?: string[], junto?: "junto"];
/** Uma fase com uma etapa de mesmo nome: o escritório divide mais se quiser. Dias corridos, como no cronograma da obra. */
const fase = (nome: string, ...servicos: Servico[]): EstruturaFluxo[number] => ({
  nome,
  etapas: [
    {
      nome,
      servicos: servicos.map(([servico, duracao_dias, lista = [], junto]) => ({
        nome: servico,
        duracao_dias,
        fornecedor_id: null,
        paralelo: junto === "junto",
        tarefas: lista,
      })),
    },
  ],
});

export const TIPOS_OBRA = [
  {
    value: "construcao",
    label: "Construção do zero",
    descricao: "Da fundação à entrega",
    estrutura: [
      fase("Preparação", ["Limpeza do terreno e tapume", 5], ["Canteiro e locação da obra", 4]),
      fase(
        "Fundação",
        ["Escavação", 7],
        ["Sapatas e baldrame", 15, ["Conferir armação", "Concretar"]],
        ["Impermeabilização", 3]
      ),
      fase(
        "Estrutura",
        ["Pilares e vigas", 25, ["Conferir armação", "Concretar"]],
        ["Laje", 15, ["Conferir escoramento", "Concretar"]],
        ["Alvenaria", 25]
      ),
      fase("Cobertura", ["Estrutura do telhado", 10], ["Telhas, calhas e rufos", 7]),
      fase(
        "Instalações",
        ["Hidráulica e esgoto", 15, ["Teste de pressão"]],
        ["Elétrica e dados", 15, ["Passar eletrodutos", "Passar fiação"], "junto"]
      ),
      fase(
        "Acabamento",
        ["Reboco e contrapiso", 20],
        ["Pisos e revestimentos", 25],
        ["Portas e janelas", 10],
        ["Pintura", 20],
        ["Louças e metais", 7]
      ),
      fase("Entrega", ["Limpeza final", 3], ["Vistoria com o cliente", 2, ["Lista de pendências", "Termo de entrega"]]),
    ],
  },
  {
    value: "reforma",
    label: "Reforma",
    descricao: "Demolição, instalações e acabamento",
    estrutura: [
      fase("Preparação", ["Proteção do local", 2], ["Demolição e retirada de entulho", 7]),
      fase(
        "Instalações",
        ["Hidráulica e esgoto", 7, ["Teste de pressão"]],
        ["Elétrica e dados", 7, ["Passar fiação"], "junto"]
      ),
      fase(
        "Acabamento",
        ["Regularização de piso e parede", 7],
        ["Pisos e revestimentos", 12],
        ["Forro e gesso", 7],
        ["Pintura", 8],
        ["Louças e metais", 4]
      ),
      fase("Entrega", ["Limpeza final", 2], ["Vistoria com o cliente", 1, ["Lista de pendências", "Termo de entrega"]]),
    ],
  },
  {
    value: "interiores",
    label: "Interiores e lojas",
    descricao: "Forro, piso, marcenaria e montagem",
    estrutura: [
      fase("Preparação", ["Conferência de medidas e proteção", 2]),
      fase("Infraestrutura", ["Elétrica e dados", 5], ["Ar-condicionado", 5, [], "junto"]),
      fase("Acabamento", ["Forro", 7], ["Piso", 5], ["Pintura", 6]),
      fase("Montagem", ["Marcenaria e mobiliário", 7], ["Iluminação", 3]),
      fase("Entrega", ["Limpeza final", 1], ["Vistoria com o cliente", 1, ["Lista de pendências", "Termo de entrega"]]),
    ],
  },
] as const satisfies readonly { value: string; label: string; descricao: string; estrutura: EstruturaFluxo }[];
export type TipoObra = (typeof TIPOS_OBRA)[number]["value"];
