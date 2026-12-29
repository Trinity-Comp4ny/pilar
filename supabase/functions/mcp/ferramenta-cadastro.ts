// Cadastros do dia a dia num par de ferramentas: achar o registro e preparar a gravação.
// O que pode ser gravado é decidido no banco (mcp_acao_def); aqui fica o que o modelo precisa saber.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

export const DOMINIOS = [
  "clientes",
  "propostas",
  "disciplinas",
  "obras",
  "documentos",
  "pessoas",
  "novos_projetos",
  "apoio_financeiro",
] as const;
export type DominioCadastro = (typeof DOMINIOS)[number];

export const AREAS: Record<DominioCadastro, string> = {
  clientes: "Clientes",
  propostas: "Propostas",
  disciplinas: "Disciplinas",
  obras: "Obras e compras",
  documentos: "Documentos",
  pessoas: "Pessoas",
  novos_projetos: "Novos projetos",
  apoio_financeiro: "Cadastros do financeiro",
};

/** ação -> domínio e campos, na ordem em que o modelo lê. O asterisco marca o obrigatório. */
export const ACOES = {
  cliente_criar: ["clientes", "nome*, sobrenome, email, contato (telefone), tipo_pessoa, origem, endereco"],
  cliente_editar: ["clientes", "nome, sobrenome, email, contato, tipo_pessoa, origem, endereco"],
  proposta_criar: [
    "propostas",
    "titulo*, tipo* (projeto|obra), cliente_id, lead_id, prazo_estimado_dias, validade, localizacao, area_m2, observacao. Sem valor nem preço: isso é na Pilar",
  ],
  proposta_editar: ["propostas", "titulo, prazo_estimado_dias, validade, localizacao, area_m2, observacao"],
  proposta_retorno: [
    "propostas",
    "proposta_id*, tipo* (contato|resposta), canal* (whatsapp|email|telefone|reuniao|outro), texto*. Só registra o que já aconteceu; não envia nada",
  ],
  disciplina_criar: [
    "disciplinas",
    "projeto_id*, nome*, descricao, data_inicio, data_fim, prioridade (Alta|Media|Baixa), horas_estimadas",
  ],
  disciplina_editar: [
    "disciplinas",
    "status (Não Iniciado|Em Andamento|Concluído), data_inicio, data_fim, prioridade (Alta|Media|Baixa), observacoes, justificativa_atraso",
  ],
  cotacao_criar: [
    "obras",
    "obra_id*, descricao*, tipo* (item|cesta), quantidade, unidade, prazo_necessidade, observacoes",
  ],
  cotacao_editar: ["obras", "descricao, quantidade, unidade, prazo_necessidade, observacoes"],
  material_criar: ["obras", "obra_id*, nome*, unidade*, categoria"],
  material_movimento: ["obras", "obra_id*, obra_material_id*, tipo* (entrada|baixa), quantidade*, data*, observacoes"],
  diario_criar: [
    "obras",
    "obra_id*, data*, clima (ensolarado|nublado|chuvoso|chuva_forte), condicao_trabalho (normal|parcial|paralisada), efetivo, atividades, ocorrencias, pendencias",
  ],
  diario_editar: ["obras", "clima, condicao_trabalho, efetivo, atividades, ocorrencias, pendencias"],
  impedimento_criar: [
    "obras",
    "rdo_id* (do diário), tipo* (falta_material|clima|pendencia_projeto|mao_de_obra|outro), descricao*",
  ],
  obra_editar: [
    "obras",
    "status (planejada|em_andamento|paralisada|concluida), data_inicio_prevista, data_fim_prevista, observacoes",
  ],
  documento_criar: ["documentos", "projeto_id*, codigo*, titulo*, disciplina_id"],
  documento_editar: ["documentos", "codigo, titulo"],
  pessoa_editar: ["pessoas", "cargo, telefone, horas_semanais"],
  projeto_criar: [
    "novos_projetos",
    "nome*, cliente_id, codigo_projeto, localizacao, prioridade (Alta|Media|Baixa), area_m2, data_inicio, data_previsao. Sem valor de contrato: isso é na Pilar",
  ],
  fornecedor_criar: ["apoio_financeiro", "nome*, cnpj, contato, email, telefone"],
  categoria_criar: ["apoio_financeiro", "nome*, tipo* (Receita|Despesa)"],
  centro_custo_criar: ["apoio_financeiro", "nome*, codigo, descricao"],
} as const satisfies Record<string, readonly [DominioCadastro, string]>;

type Acao = keyof typeof ACOES;

export const TIPOS_DE_BUSCA = {
  obras: "obras",
  cotacoes: "obras",
  materiais: "obras",
  diarios: "obras",
  documentos: "documentos",
  pessoas: "pessoas",
} as const satisfies Record<string, DominioCadastro>;

export const NOME_PREPARAR = "preparar_cadastro";
export const NOME_BUSCAR = "buscar_cadastro";

/** As duas ferramentas, listando só as ações e os tipos dos domínios que o app pode anunciar. */
export function ferramentasCadastro(anunciados: readonly DominioCadastro[]): DescricaoFerramenta[] {
  const acoes = (Object.keys(ACOES) as Acao[]).filter((a) => anunciados.includes(ACOES[a][0]));
  if (acoes.length === 0) return [];
  const tipos = Object.entries(TIPOS_DE_BUSCA)
    .filter(([, dominio]) => anunciados.includes(dominio))
    .map(([tipo]) => tipo);
  const preparar: DescricaoFerramenta = {
    name: NOME_PREPARAR,
    title: "Preparar cadastro ou alteração",
    description:
      "Prepara a criação ou a alteração de um registro. Para editar, mande id. Datas em AAAA-MM-DD. " +
      "Não invente dado que o usuário não deu. Nada é gravado ainda: mostre o que vai mudar, pergunte e só então use confirmar_mudanca com tipo cadastro. Campos por ação:\n" +
      acoes.map((a) => `- ${a}: ${ACOES[a][1]}`).join("\n"),
    inputSchema: {
      type: "object",
      properties: {
        acao: { type: "string", enum: acoes },
        id: { type: "string", format: "uuid" },
        dados: { type: "object" },
        chave_requisicao: { type: "string", format: "uuid" },
      },
      required: ["acao", "dados", "chave_requisicao"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  };
  if (tipos.length === 0) return [preparar];
  return [
    preparar,
    {
      name: NOME_BUSCAR,
      title: "Buscar registro para cadastro",
      description:
        "Acha o UUID de obras, cotações, materiais, diários, documentos ou pessoas. pai_id filtra pela obra ou, em documentos, pelo projeto. Devolve até 30. Para os demais, use as outras buscas.",
      inputSchema: {
        type: "object",
        properties: {
          tipo: { type: "string", enum: tipos },
          texto: { type: "string", maxLength: 100 },
          pai_id: { type: "string", format: "uuid" },
        },
        required: ["tipo"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
  ];
}

export async function permissoesCadastro(db: SupabaseClient, clientId: string | null): Promise<DominioCadastro[]> {
  if (!clientId || !z.string().uuid().safeParse(clientId).success) return [];
  const ligados = await Promise.all(
    DOMINIOS.map(async (dominio) => {
      try {
        const args = { p_client_id: clientId, p_dominio: dominio };
        const { data, error } = await db.rpc("mcp_acao_permissao", args, { get: true });
        return !error && data === true;
      } catch {
        return false;
      }
    })
  );
  return DOMINIOS.filter((_, i) => ligados[i]);
}

const preparo = z
  .object({
    acao: z.enum(Object.keys(ACOES) as [Acao, ...Acao[]]),
    id: z.string().uuid().optional(),
    dados: z.record(z.union([z.string().max(2000), z.number(), z.null()])),
    chave_requisicao: z.string().uuid(),
  })
  .strict();

const busca = z
  .object({
    tipo: z.enum(Object.keys(TIPOS_DE_BUSCA) as [string, ...string[]]),
    texto: z.string().max(100).optional(),
    pai_id: z.string().uuid().optional(),
  })
  .strict();

type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };

export async function executarCadastro(
  admin: SupabaseClient,
  identidade: Identidade,
  autorizados: readonly DominioCadastro[],
  nome: string,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  const pedido = nome === NOME_BUSCAR ? busca.safeParse(argumentos) : preparo.safeParse(argumentos);
  if (!pedido.success) return resultadoErro("Confira os campos: há algum faltando, sobrando ou em formato errado.");
  const dominio =
    "acao" in pedido.data
      ? ACOES[pedido.data.acao][0]
      : TIPOS_DE_BUSCA[pedido.data.tipo as keyof typeof TIPOS_DE_BUSCA];
  if (!identidade.sessionId || !autorizados.includes(dominio)) {
    return resultadoErro(
      `Ligue ${AREAS[dominio]} para este app na Pilar, em Configurações > Integrações > Apps de IA, e peça de novo. Nada mudou.`
    );
  }
  const quem = {
    empresa_id: identidade.empresaId,
    usuario_id: identidade.usuarioId,
    client_id: identidade.clientId,
  };
  try {
    if (!("acao" in pedido.data)) {
      const { data, error } = await admin.rpc("mcp_acao_buscar", {
        p_tipo: pedido.data.tipo,
        p_texto: pedido.data.texto ?? null,
        p_pai: pedido.data.pai_id ?? null,
        p_quem: quem,
        p_session_id: identidade.sessionId,
      });
      return error ? resultadoErro("Não foi possível buscar agora.") : resultadoOk({ registros: data ?? [] });
    }
    const { acao, id, dados, chave_requisicao } = pedido.data;
    const { data, error } = await admin.rpc("mcp_acao_preparar", {
      p_acao: acao,
      p_id: id ?? null,
      p_dados: dados,
      p_quem: { ...quem, chave_requisicao },
      p_session_id: identidade.sessionId,
    });
    if (error || !data || typeof data.id !== "string") {
      return resultadoErro(
        "Não foi possível preparar. Confira os campos obrigatórios, os valores aceitos, os UUIDs e se o usuário pode fazer isso na Pilar."
      );
    }
    return resultadoOk({
      solicitacao_id: data.id,
      tipo: "cadastro",
      status: data.status,
      mudanca: data.mudanca,
      mensagem:
        data.status !== "pending_review"
          ? "Este pedido já foi decidido."
          : data.pode_confirmar_na_conversa === true
            ? "Mostre o que vai mudar e pergunte. Com o sim, chame confirmar_mudanca."
            : "O limite de mudanças em poucos minutos foi atingido. Nada mudou; tente daqui a alguns minutos.",
    });
  } catch {
    return resultadoErro("Não foi possível concluir. Tente novamente.");
  }
}
