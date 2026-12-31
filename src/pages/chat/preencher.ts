/**
 * Do que o agente entendeu para o formulário do app. É a única tradução entre os dois: o destino é
 * tipado pelo próprio formulário (`InicialPorEntidade`), então campo renomeado ou tirado do app
 * quebra a compilação aqui, e campo novo aparece sozinho quando o formulário abre pelo chat.
 */
import type { EntidadeComFormulario, InicialPorEntidade, Preenchido } from "@/components/cadastro/FormulariosDoApp";
import { lancamentoPadrao, lancamentoSchema } from "@/components/cadastro/FormulariosDoApp";
import { CONTRACT_TYPE_LABELS, CONTRACT_TYPES, type ContractType } from "@/constants";
import { formatValorToInput } from "@/lib/currencyUtils";
import { formatDate, formatNumber } from "@/lib/format";
import { formatCPF, formatCNPJ, formatDocument, formatPhone, validateCNPJ, validateEmail } from "@/lib/maskUtils";
import { pessoaDefaultValues, pessoaSchema } from "@/schemas/pessoaSchema";
import type { DraftCampos } from "./chatTipos";

type Item = { id: string; nome: string };
export type Listas = Partial<
  Record<"categorias" | "projetos" | "clientes" | "fornecedores" | "contas" | "cartoes" | "responsaveis", Item[]>
>;
type Linha = { rotulo: string; valor: string };
export type Ficha = Preenchido & {
  linhas: Linha[];
  /** O que falta para criar com um toque. Com algo aqui, o caminho é o formulário. */
  falta?: string;
  /** O que vai para a criação de um toque, com os nomes já trocados por ids. */
  campos: DraftCampos;
};

const FORMULARIOS: Record<EntidadeComFormulario, true> = {
  cliente: true,
  fornecedor: true,
  pessoa: true,
  lead: true,
  conta: true,
  cartao: true,
  receita: true,
  despesa: true,
  projeto: true,
  aditivo: true,
};
export const temFormulario = (entidade: string): entidade is EntidadeComFormulario => entidade in FORMULARIOS;

// Campos crus da extração: cada entidade tem os seus e nenhum é garantido.
type Crus = Record<string, unknown>;
const texto = (v: unknown): string => (v == null ? "" : String(v).trim());
const numero = (v: unknown): number | undefined => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
};
const dinheiro = (v: unknown): string => {
  const n = numero(v);
  return n === undefined ? "" : formatValorToInput(n);
};
/** Só data de verdade passa: o modelo às vezes devolve "amanhã". */
const dia = (v: unknown): string => {
  const t = texto(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t)) ? t : "";
};
const data = (iso: string): Date => new Date(`${iso}T12:00:00`);
const hoje = (): string => new Date().toLocaleDateString("sv-SE");

/** O id que o agente já trouxe ou o item da lista cujo nome bate com o que a pessoa disse. */
export function acharPorNome(lista: Item[] | undefined, id: unknown, nome: unknown): Item | undefined {
  const direto = lista?.find((x) => x.id === id);
  if (direto) return direto;
  const alvo = texto(nome).toLowerCase();
  if (!alvo) return undefined;
  return (
    lista?.find((x) => x.nome?.toLowerCase() === alvo) ??
    lista?.find((x) => x.nome && (x.nome.toLowerCase().includes(alvo) || alvo.includes(x.nome.toLowerCase())))
  );
}

/** Nome que não achou cadastro aparece assim mesmo: sumir com ele esconderia a falta. */
const vinculo = (achado: Item | undefined, nome: unknown): string =>
  achado?.nome ?? (texto(nome) ? `${texto(nome)} (sem cadastro)` : "");

const linhasDe = (pares: [string, string | undefined][]): Linha[] =>
  pares.flatMap(([rotulo, valor]) => (valor ? [{ rotulo, valor }] : []));

/** Primeiro erro da validação do próprio formulário, para dizer o que falta. */
const primeiroErro = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? undefined : r.error?.issues[0]?.message;

const CONTRATOS: Record<string, ContractType> = {
  pj: CONTRACT_TYPES.PJ,
  clt: CONTRACT_TYPES.CLT,
  estagio: CONTRACT_TYPES.ESTAGIARIO,
  estagiario: CONTRACT_TYPES.ESTAGIARIO,
  socio: CONTRACT_TYPES.SOCIO,
  terceirizado: CONTRACT_TYPES.TERCEIRIZADO,
  freelancer: CONTRACT_TYPES.TERCEIRIZADO,
};
const contrato = (v: unknown): ContractType | undefined =>
  CONTRATOS[
    texto(v)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
  ];

function cliente(c: Crus): Ficha {
  const inicial: InicialPorEntidade["cliente"] = {
    nome: texto(c.nome),
    sobrenome: texto(c.sobrenome),
    cpf_cnpj: formatDocument(texto(c.cpf_cnpj)),
    email: texto(c.email),
    contato: texto(c.contato) && formatPhone(texto(c.contato)),
    origem: texto(c.origem),
    endereco: texto(c.endereco),
  };
  return {
    entidade: "cliente",
    inicial,
    campos: inicial,
    falta: inicial.nome ? undefined : "Informe o nome",
    linhas: linhasDe([
      ["Nome", [inicial.nome, inicial.sobrenome].filter(Boolean).join(" ")],
      ["CPF ou CNPJ", inicial.cpf_cnpj],
      ["E-mail", inicial.email],
      ["Telefone", inicial.contato],
      ["Origem", inicial.origem],
      ["Endereço", inicial.endereco],
    ]),
  };
}

function fornecedor(c: Crus): Ficha {
  const inicial: InicialPorEntidade["fornecedor"] = {
    nome: texto(c.nome),
    cnpj: texto(c.cnpj) && formatCNPJ(texto(c.cnpj)),
    contato: texto(c.contato),
    telefone: texto(c.telefone) && formatPhone(texto(c.telefone)),
    email: texto(c.email),
  };
  const { categorias: _semCategoria, ...campos } = inicial;
  return {
    entidade: "fornecedor",
    inicial,
    campos,
    falta: inicial.nome ? undefined : "Informe o nome",
    linhas: linhasDe([
      ["Nome", inicial.nome],
      ["CNPJ", inicial.cnpj],
      ["Contato", inicial.contato],
      ["Telefone", inicial.telefone],
      ["E-mail", inicial.email],
    ]),
  };
}

function pessoa(c: Crus): Ficha {
  const tipo = contrato(c.tipo_contrato);
  const inicial: InicialPorEntidade["pessoa"] = {
    primeiro_nome: texto(c.primeiro_nome),
    sobrenome: texto(c.sobrenome),
    email: texto(c.email),
    cargo: texto(c.cargo),
    cpf: texto(c.cpf) && formatCPF(texto(c.cpf)),
    telefone: texto(c.telefone) && formatPhone(texto(c.telefone)),
    salario_fixo: dinheiro(c.salario_fixo),
    valor_m2: dinheiro(c.valor_m2),
    cnpj: texto(c.cnpj) && formatCNPJ(texto(c.cnpj)),
    razao_social: texto(c.razao_social),
    ...(tipo && { tipo_contrato: tipo }),
  };
  return {
    entidade: "pessoa",
    inicial,
    campos: {
      ...inicial,
      tipo_contrato: tipo ?? pessoaDefaultValues.tipo_contrato,
      salario_fixo: numero(c.salario_fixo),
      valor_m2: numero(c.valor_m2),
    } as DraftCampos,
    falta: primeiroErro(pessoaSchema.safeParse({ ...pessoaDefaultValues, ...inicial })),
    linhas: linhasDe([
      ["Nome", [inicial.primeiro_nome, inicial.sobrenome].filter(Boolean).join(" ")],
      ["E-mail", inicial.email],
      ["Cargo", inicial.cargo],
      ["Contrato", CONTRACT_TYPE_LABELS[tipo ?? pessoaDefaultValues.tipo_contrato]],
      ["CPF", inicial.cpf],
      ["CNPJ", inicial.cnpj],
      ["Razão social", inicial.razao_social],
      ["Telefone", inicial.telefone],
      ["Salário fixo", inicial.salario_fixo],
      ["Valor por m²", inicial.valor_m2],
    ]),
  };
}

function lead(c: Crus, listas: Listas): Ficha {
  const responsavel = acharPorNome(listas.responsaveis, c.responsavel_id, "");
  const inicial: InicialPorEntidade["lead"] = {
    nome: texto(c.nome),
    sobrenome: texto(c.sobrenome),
    email: texto(c.email),
    contato: texto(c.contato) && formatPhone(texto(c.contato)),
    origem: texto(c.origem),
    valor_estimado: dinheiro(c.valor_estimado),
    empresa_lead: texto(c.empresa_lead),
    cnpj: texto(c.cnpj) && formatCNPJ(texto(c.cnpj)),
    notas: texto(c.notas),
    responsavel_id: texto(c.responsavel_id),
    previsao_fechamento: dia(c.previsao_fechamento),
  };
  return {
    entidade: "lead",
    inicial,
    campos: { ...inicial, valor_estimado: numero(c.valor_estimado) },
    falta: !inicial.nome
      ? "Informe o nome"
      : inicial.email && !validateEmail(inicial.email)
        ? "Confira o e-mail"
        : inicial.cnpj && !validateCNPJ(inicial.cnpj)
          ? "Confira o CNPJ"
          : undefined,
    linhas: linhasDe([
      ["Nome", [inicial.nome, inicial.sobrenome].filter(Boolean).join(" ")],
      ["Empresa", inicial.empresa_lead],
      ["E-mail", inicial.email],
      ["Telefone", inicial.contato],
      ["Origem", inicial.origem],
      ["Valor estimado", inicial.valor_estimado],
      ["CNPJ", inicial.cnpj],
      ["Fechamento previsto", inicial.previsao_fechamento && formatDate(inicial.previsao_fechamento)],
      ["Responsável", responsavel?.nome],
      ["Notas", inicial.notas],
    ]),
  };
}

function conta(c: Crus): Ficha {
  const inicial: InicialPorEntidade["conta"] = {
    nome: texto(c.nome),
    banco: texto(c.banco),
    saldoInicial: dinheiro(c.saldo_inicial),
    chavePix: texto(c.chave_pix),
  };
  return {
    entidade: "conta",
    inicial,
    campos: {
      nome: inicial.nome,
      banco: inicial.banco,
      saldo_inicial: numero(c.saldo_inicial),
      chave_pix: inicial.chavePix,
    } as DraftCampos,
    falta: !inicial.nome ? "Informe o nome" : !inicial.banco ? "Informe o banco" : undefined,
    linhas: linhasDe([
      ["Nome", inicial.nome],
      ["Banco", inicial.banco],
      ["Saldo inicial", inicial.saldoInicial],
      ["Chave PIX", inicial.chavePix],
    ]),
  };
}

function cartao(c: Crus, listas: Listas): Ficha {
  const paga = acharPorNome(listas.contas, c.conta_pagamento_id, "");
  const tipo = c.tipo === "debito" ? "debito" : "credito";
  const inicial: InicialPorEntidade["cartao"] = {
    nome: texto(c.nome),
    limite: dinheiro(c.limite),
    diaFechamento: texto(c.dia_fechamento),
    diaVencimento: texto(c.dia_vencimento),
    tipoCartao: tipo,
    contaPagamentoId: paga?.id ?? "",
  };
  const falta = !inicial.nome
    ? "Informe o nome"
    : !inicial.diaFechamento || !inicial.diaVencimento
      ? "Informe o fechamento e o vencimento"
      : undefined;
  return {
    entidade: "cartao",
    inicial,
    campos: {
      nome: inicial.nome,
      limite: numero(c.limite),
      dia_fechamento: numero(c.dia_fechamento),
      dia_vencimento: numero(c.dia_vencimento),
      tipo,
      conta_pagamento_id: paga?.id,
    },
    falta,
    linhas: linhasDe([
      ["Nome", inicial.nome],
      ["Tipo", tipo === "debito" ? "Débito" : "Crédito"],
      ["Limite", inicial.limite],
      ["Fechamento", inicial.diaFechamento && `Dia ${inicial.diaFechamento}`],
      ["Vencimento", inicial.diaVencimento && `Dia ${inicial.diaVencimento}`],
      ["Paga pela conta", paga?.nome],
    ]),
  };
}

function lancamento(entidade: "receita" | "despesa", c: Crus, listas: Listas): Ficha {
  const receita = entidade === "receita";
  const quitado = ["Recebido", "Recebida", "Pago"].includes(texto(c.status));
  const categoria = acharPorNome(listas.categorias, c.categoria_id, c.categoria_nome);
  const projeto = acharPorNome(listas.projetos, c.projeto_id, c.projeto_nome);
  const outroNome = receita ? c.cliente_nome : c.fornecedor_nome;
  const outro = receita
    ? acharPorNome(listas.clientes, c.cliente_id, outroNome)
    : acharPorNome(listas.fornecedores, c.fornecedor_id, outroNome);
  const noCartao = !receita && !!(texto(c.cartao_id) || texto(c.cartao_nome));
  const cartao = noCartao ? acharPorNome(listas.cartoes, c.cartao_id, c.cartao_nome) : undefined;
  // Uma conta só na empresa: não há o que perguntar.
  const unica = quitado && listas.contas?.length === 1 ? listas.contas[0].id : undefined;
  const conta = noCartao ? undefined : acharPorNome(listas.contas, c.conta_id ?? unica, "");

  const quitacao = dia(receita ? c.data_recebimento : c.data_pagamento);
  const vencimento = dia(c.data_vencimento) || quitacao || hoje();
  const competencia = dia(c.data_competencia);
  const parcelas = Math.max(1, Math.trunc(numero(c.parcelas) ?? 1));
  const status = quitado && !noCartao ? (receita ? "Recebida" : "Pago") : "Pendente";
  const valor = numero(c.valor);
  const forma = noCartao
    ? (cartao as { tipo?: string } | undefined)?.tipo === "debito"
      ? "Cartão de Débito"
      : "Cartão de Crédito"
    : texto(c.forma_pagamento);

  const inicial: InicialPorEntidade["receita"] = {
    descricao: texto(c.descricao),
    valorTotal: dinheiro(c.valor),
    dataVencimento: data(vencimento),
    status,
    formaPagamento: forma,
    parcelas: String(parcelas),
    categoriaId: categoria?.id ?? "",
    projetoId: projeto?.id ?? "",
    contaId: conta?.id ?? "",
    cartaoId: cartao?.id ?? "",
    clienteId: receita ? (outro?.id ?? "") : "",
    fornecedorId: receita ? "" : (outro?.id ?? ""),
    notaFiscal: texto(c.nota_fiscal),
    observacao: texto(c.observacao),
    ...(competencia && { dataCompetencia: data(competencia) }),
  };
  const falta =
    noCartao && !cartao
      ? "Escolha o cartão"
      : primeiroErro(lancamentoSchema.safeParse({ ...lancamentoPadrao(entidade), ...inicial }));
  return {
    entidade,
    inicial,
    campos: {
      descricao: inicial.descricao,
      valor,
      // O banco diz "Recebido"; o formulário diz "Recebida".
      status: status === "Recebida" ? "Recebido" : status,
      data_vencimento: vencimento,
      ...(status !== "Pendente" && {
        [receita ? "data_recebimento" : "data_pagamento"]: quitacao || vencimento,
      }),
      ...(competencia && { data_competencia: competencia }),
      forma_pagamento: forma || undefined,
      observacao: inicial.observacao || undefined,
      categoria_id: categoria?.id,
      projeto_id: projeto?.id,
      [receita ? "cliente_id" : "fornecedor_id"]: outro?.id,
      conta_id: conta?.id,
      cartao_id: cartao?.id,
      // Compra no cartão entra inteira na fatura, como sempre foi pelo chat.
      parcelas: noCartao ? undefined : parcelas,
      em_grupo: !noCartao && parcelas > 1,
    },
    falta: falta ?? (noCartao && parcelas > 1 ? "Confira as parcelas no cartão" : undefined),
    linhas: linhasDe([
      ["Descrição", inicial.descricao],
      ["Valor", inicial.valorTotal],
      ["Parcelas", parcelas > 1 && valor ? `${parcelas}x de ${formatValorToInput(valor / parcelas)}` : undefined],
      [parcelas > 1 ? "Primeiro vencimento" : "Vencimento", formatDate(vencimento)],
      ["Situação", status],
      [receita ? "Recebida em" : "Paga em", status !== "Pendente" ? formatDate(quitacao || vencimento) : undefined],
      [receita ? "Cliente" : "Fornecedor", vinculo(outro, outroNome)],
      ["Categoria", vinculo(categoria, c.categoria_nome)],
      ["Projeto", vinculo(projeto, c.projeto_nome)],
      ["Pagamento", forma],
      ["Conta", conta?.nome],
      ["Cartão", vinculo(cartao, c.cartao_nome)],
      ["Nota fiscal", inicial.notaFiscal],
      ["Observação", inicial.observacao],
    ]),
  };
}

function projeto(c: Crus, listas: Listas): Ficha {
  const dono = acharPorNome(listas.clientes, c.cliente_id, c.cliente_nome);
  const inicial: InicialPorEntidade["projeto"] = {
    nome: texto(c.nome),
    codigo_projeto: texto(c.codigo_projeto),
    cliente_id: dono?.id ?? "",
    localizacao: texto(c.localizacao),
    valor_contrato: dinheiro(c.valor_contrato),
    area_m2: texto(c.area_m2),
    data_inicio: dia(c.data_inicio),
    data_previsao: dia(c.data_previsao),
    data_final: dia(c.data_final),
    parcelas: texto(c.parcelas),
    observacao: texto(c.observacao),
    ...(texto(c.prioridade) && { prioridade: texto(c.prioridade) as InicialPorEntidade["projeto"]["prioridade"] }),
  };
  const area = numero(c.area_m2);
  return {
    entidade: "projeto",
    inicial,
    campos: c as DraftCampos,
    // Etapas, disciplinas e parcelas nascem no formulário: criar sem passar por ele deixaria o projeto pela metade.
    falta: "Confira as etapas, as disciplinas e o pagamento",
    linhas: linhasDe([
      ["Nome", inicial.nome],
      ["Código", inicial.codigo_projeto],
      ["Cliente", vinculo(dono, c.cliente_nome)],
      ["Local", inicial.localizacao],
      ["Valor do contrato", inicial.valor_contrato],
      ["Área", area !== undefined ? `${formatNumber(area)} m²` : undefined],
      ["Prioridade", inicial.prioridade === "Media" ? "Média" : inicial.prioridade],
      ["Início", inicial.data_inicio && formatDate(inicial.data_inicio)],
      ["Previsão de entrega", inicial.data_previsao && formatDate(inicial.data_previsao)],
      ["Entrega final", inicial.data_final && formatDate(inicial.data_final)],
      ["Parcelas", inicial.parcelas],
      ["Observação", inicial.observacao],
    ]),
  };
}

/** Margem que o chat sempre aplicou sobre o custo dos itens. O valor é conferido no formulário. */
const MARGEM_ADITIVO = 1.3;

function aditivo(c: Crus, listas: Listas): Ficha {
  const alvo = acharPorNome(listas.projetos, c.projeto_id, c.projeto_nome);
  const itens = ((c.itens as DraftCampos["itens"]) ?? []).filter((i) => texto(i.descricao));
  const custo = itens.reduce((soma, i) => soma + (numero(i.custo) ?? 0), 0);
  const valor = Math.round(custo * MARGEM_ADITIVO * 100) / 100;
  // O formulário não tem lista de itens: eles vão escritos no motivo, para não se perderem.
  const lista = itens
    .map((i) => {
      const horas = numero(i.horas);
      return `- ${[texto(i.descricao), texto(i.disciplina), horas ? `${formatNumber(horas)} h` : ""].filter(Boolean).join(", ")}`;
    })
    .join("\n");
  const inicial: InicialPorEntidade["aditivo"] = {
    projetoId: alvo?.id,
    descricao: texto(c.descricao),
    motivo: [texto(c.justificativa), lista].filter(Boolean).join("\n\n"),
    valor: valor || undefined,
  };
  return {
    entidade: "aditivo",
    inicial,
    campos: c as DraftCampos,
    falta: "Confira o motivo e o valor",
    linhas: linhasDe([
      ["Projeto", vinculo(alvo, c.projeto_nome)],
      ["Descrição", inicial.descricao],
      ["Motivo", texto(c.justificativa)],
      ["Itens", itens.map((i) => texto(i.descricao)).join(", ")],
      ["Valor sugerido (custo + 30%)", dinheiro(inicial.valor)],
    ]),
  };
}

/** Preenche o formulário da entidade e o resumo que aparece na conversa. */
export function preencher(entidade: EntidadeComFormulario, campos: DraftCampos, listas: Listas = {}): Ficha {
  const c = campos as Crus;
  switch (entidade) {
    case "cliente":
      return cliente(c);
    case "fornecedor":
      return fornecedor(c);
    case "pessoa":
      return pessoa(c);
    case "lead":
      return lead(c, listas);
    case "conta":
      return conta(c);
    case "cartao":
      return cartao(c, listas);
    case "receita":
    case "despesa":
      return lancamento(entidade, c, listas);
    case "projeto":
      return projeto(c, listas);
    case "aditivo":
      return aditivo(c, listas);
  }
}
