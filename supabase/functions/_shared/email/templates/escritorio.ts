/**
 * E-mails que o escritório manda ao cliente final, via Pilar.
 *
 * O cabeçalho é sempre o da Pilar: o escritório aparece nomeado no texto, no
 * rodapé e no remetente ("<Empresa> via Pilar", com reply-to no e-mail dela).
 * Sem logo de terceiro no cabeçalho, que exigiria curar o ativo de cada cliente.
 */

import { BRAND } from "../brand.ts";
import { html, multiline } from "../html.ts";
import {
  button,
  callout,
  card,
  codeBox,
  divider,
  em,
  emphasis,
  kv,
  kvDivider,
  label,
  paragraph,
  shell,
  small,
  spacer,
  strong,
} from "../layout.ts";
import type { EmailTemplate } from "./types.ts";

const rodape = (empresaNome: string) => `Enviado por ${empresaNome} via ${BRAND.nome}.`;

export function templateMensagemManual(params: {
  assunto: string;
  mensagem: string;
  empresaNome: string;
}): EmailTemplate {
  const { assunto, mensagem, empresaNome } = params;
  return {
    subject: assunto,
    html: shell({
      preview: mensagem.slice(0, 140),
      footerNote: rodape(empresaNome),
      hero: {
        titulo: assunto,
        lead: html`${strong(empresaNome)} enviou esta mensagem para você.`,
      },
      content: [
        paragraph(multiline(mensagem), { mt: 0 }),
        divider(),
        small(html`Responda este e-mail para falar com a equipe de ${strong(empresaNome)}.`, { mt: 0 }),
      ],
    }),
  };
}

export function templateCobrancaDireta(params: {
  clienteNome: string;
  empresaNome: string;
  descricao: string;
  valorFormatado: string;
  dataVencimento: string;
  vencida: boolean;
  pixChave?: string;
  pixInstrucoes?: string;
  /** Texto de abertura (SPEC 148): substitui o lead padrão. Texto livre, escapado aqui. */
  abertura?: string;
  /** Assunto próprio (SPEC 148): substitui o padrão por vencida/a vencer. */
  assunto?: string;
  /** Página de pagamentos do projeto no portal (SPEC 205). Só para cliente com acesso ativo. */
  portalUrl?: string;
}): EmailTemplate {
  const {
    clienteNome,
    empresaNome,
    descricao,
    valorFormatado,
    dataVencimento,
    vencida,
    pixChave,
    pixInstrucoes,
    abertura,
    assunto,
    portalUrl,
  } = params;

  const pix = pixChave
    ? [spacer(26), label("Chave Pix"), codeBox(pixChave), ...(pixInstrucoes ? [small(pixInstrucoes, { mt: 8 })] : [])]
    : [];

  return {
    subject: assunto ?? (vencida ? `Fatura em atraso: ${descricao}` : `Lembrete de pagamento: ${descricao}`),
    html: shell({
      preview: vencida ? `Fatura em atraso, ${valorFormatado}` : `Vence em ${dataVencimento}, ${valorFormatado}`,
      footerNote: `Você recebeu esta cobrança de ${empresaNome} via ${BRAND.nome}.`,
      hero: {
        titulo: vencida ? html`Fatura ${emphasis(em("em atraso"), "negative")}` : html`${em("Lembrete")} de pagamento`,
        lead: abertura
          ? multiline(abertura)
          : vencida
            ? html`Olá, ${strong(clienteNome)}. A fatura de ${strong(empresaNome)} abaixo venceu e continua em aberto.`
            : html`Olá, ${strong(clienteNome)}. ${strong(empresaNome)} enviou esta cobrança referente ao serviço abaixo.`,
      },
      content: [
        card(
          [
            kv("Descrição", descricao),
            kvDivider(),
            kv("Valor", valorFormatado, { size: "xl" }),
            kvDivider(),
            kv("Vencimento", dataVencimento, { tone: vencida ? "negative" : undefined }),
          ],
          { accent: vencida ? "negative" : "brand", mt: 0 }
        ),
        ...pix,
        ...(portalUrl
          ? [
              button("Ver parcela no portal", portalUrl),
              small("Já pagou? Informe o pagamento e envie o comprovante pelo portal.", { mt: 12 }),
            ]
          : []),
        divider(),
        small(html`Em caso de dúvida, responda este e-mail: ele vai direto para ${strong(empresaNome)}.`, { mt: 0 }),
      ],
    }),
  };
}

/** Resposta do escritório ao comprovante que o cliente enviou pelo portal (SPEC 205). */
export function templateConferenciaPagamento(params: {
  nomeCliente: string;
  empresaNome: string;
  projetoNome: string;
  descricao: string;
  valorFormatado: string;
  /** Preenchido = o escritório recebeu só uma parte e este é o saldo da parcela. */
  faltaFormatado?: string;
  pagoEm: string;
  /** Preenchido = comprovante recusado; null = pagamento confirmado. */
  motivoRecusa: string | null;
  portalUrl: string;
}): EmailTemplate {
  const { nomeCliente, empresaNome, projetoNome, descricao, valorFormatado, faltaFormatado, pagoEm } = params;
  const { motivoRecusa, portalUrl } = params;
  const recusado = motivoRecusa !== null;

  return {
    subject: recusado ? `Comprovante recusado: ${descricao}` : `Pagamento confirmado: ${descricao}`,
    html: shell({
      preview: recusado ? `${empresaNome} explicou o motivo` : `${empresaNome} confirmou o recebimento`,
      footerNote: rodape(empresaNome),
      hero: {
        titulo: recusado
          ? html`Seu comprovante foi ${emphasis(em("recusado"), "negative")}`
          : html`Pagamento ${em("confirmado")}`,
        lead: recusado
          ? html`Olá, ${strong(nomeCliente)}. ${strong(empresaNome)} conferiu o comprovante e não confirmou o pagamento.
            A parcela continua em aberto.`
          : html`Olá, ${strong(nomeCliente)}. ${strong(empresaNome)} conferiu o comprovante e confirmou o
            recebimento${faltaFormatado ? " de uma parte da parcela" : ""}.`,
      },
      content: [
        ...(motivoRecusa ? [callout(html`${strong("Motivo:")} ${multiline(motivoRecusa)}`, "warning", { mt: 0 })] : []),
        card(
          [
            kv("Parcela", descricao),
            kvDivider(),
            kv("Projeto", projetoNome),
            kvDivider(),
            kv(faltaFormatado ? "Valor recebido" : "Valor", valorFormatado),
            ...(faltaFormatado ? [kvDivider(), kv("Falta pagar", faltaFormatado)] : []),
            kvDivider(),
            kv(recusado ? "Data informada" : "Recebido em", pagoEm),
          ],
          { mt: recusado ? 16 : 0 }
        ),
        button(recusado ? "Enviar outro comprovante" : "Ver no portal", portalUrl),
        divider(),
        small(html`Em caso de dúvida, responda este e-mail: ele vai direto para ${strong(empresaNome)}.`, { mt: 0 }),
      ],
    }),
  };
}

export function templateAcessoPortalCliente(params: {
  nomeCliente: string;
  email: string;
  conviteUrl: string;
  isReset?: boolean;
  empresaNome?: string;
}): EmailTemplate {
  const { nomeCliente, email, conviteUrl, isReset = false, empresaNome } = params;
  const quem = empresaNome ? strong(empresaNome) : "Seu escritório";

  return {
    subject: isReset ? "Defina sua nova senha do portal" : "Seu acesso ao portal do cliente",
    html: shell({
      preview: isReset ? "Defina uma nova senha para o portal do cliente" : "Defina sua senha de acesso ao portal",
      footerNote: empresaNome
        ? `Acesso criado por ${empresaNome} via ${BRAND.nome}.`
        : "Você recebeu este e-mail porque um escritório criou seu acesso ao portal.",
      hero: {
        titulo: isReset ? html`Defina sua ${em("nova senha")}` : html`Seu acesso ao ${em("portal do cliente")}`,
        lead: isReset
          ? html`Olá, ${strong(nomeCliente)}. ${quem} pediu a redefinição da senha do seu acesso. Clique no botão abaixo
            para escolher uma senha nova.`
          : html`Olá, ${strong(nomeCliente)}. ${quem} criou seu acesso ao portal, onde você acompanha o andamento do
            projeto, entregas e aprovações. Clique no botão abaixo para escolher sua senha.`,
      },
      content: [
        card([kv("E-mail", email)], { mt: 0 }),
        button(isReset ? "Definir nova senha" : "Definir minha senha", conviteUrl),
        callout("Este link expira em 72 horas e só pode ser usado uma vez.", "info"),
      ],
    }),
  };
}

export function templateSolicitacaoCliente(params: {
  nomeCliente: string;
  titulo: string;
  descricao?: string | null;
  /** Onde a solicitação vive, já em texto: "Obra Casa do Lago" ou "Projeto Residência Lago". */
  origem: string;
  portalUrl: string;
  empresaNome?: string;
}): EmailTemplate {
  const { nomeCliente, titulo, descricao, origem, portalUrl, empresaNome } = params;
  const quem = empresaNome ? strong(empresaNome) : "Seu escritório";

  return {
    subject: `Precisamos de você: ${titulo}`,
    html: shell({
      preview: `${empresaNome ?? "Seu escritório"} enviou uma solicitação pelo portal`,
      footerNote: empresaNome
        ? `Enviado por ${empresaNome} via ${BRAND.nome}.`
        : "Você recebeu este e-mail porque um escritório enviou uma solicitação pelo portal do cliente.",
      hero: {
        titulo: html`Uma solicitação ${em("aguarda você")}`,
        lead: html`Olá, ${strong(nomeCliente)}. ${quem} enviou uma solicitação pelo portal. Abra para aprovar ou pedir
        revisão.`,
      },
      content: [
        card([kv("Solicitação", titulo), kv("Onde", origem), ...(descricao ? [kv("Detalhes", descricao)] : [])], {
          mt: 0,
        }),
        button("Abrir no portal", portalUrl),
      ],
    }),
  };
}

export function templateMensagemPortal(params: {
  nomeCliente: string;
  autor: string;
  trecho: string;
  origem: string;
  portalUrl: string;
  empresaNome?: string;
}): EmailTemplate {
  const { nomeCliente, autor, trecho, origem, portalUrl, empresaNome } = params;
  const curto = trecho.length > 280 ? `${trecho.slice(0, 280).trimEnd()}…` : trecho;

  return {
    subject: `Nova mensagem de ${empresaNome ?? autor}`,
    html: shell({
      preview: `${autor} escreveu pelo portal`,
      footerNote: empresaNome
        ? `Enviado por ${empresaNome} via ${BRAND.nome}.`
        : "Você recebeu este e-mail porque um escritório escreveu pelo portal do cliente.",
      hero: {
        titulo: html`Você tem uma ${em("mensagem nova")}`,
        lead: html`Olá, ${strong(nomeCliente)}. ${strong(autor)} escreveu para você no portal. Para não encher sua
        caixa, mensagens seguidas chegam em um aviso só.`,
      },
      content: [card([kv("Onde", origem), kv("Mensagem", curto)], { mt: 0 }), button("Responder no portal", portalUrl)],
    }),
  };
}

export function templateConviteAcessoCampo(params: {
  nome: string;
  email: string;
  conviteUrl: string;
  empresaNome?: string;
}): EmailTemplate {
  const { nome, email, conviteUrl, empresaNome } = params;
  const quem = empresaNome ? strong(empresaNome) : "O escritório";

  return {
    subject: "Seu acesso ao Pilar Campo",
    html: shell({
      preview: "Defina sua senha de acesso ao Pilar Campo",
      footerNote: empresaNome
        ? `Acesso criado por ${empresaNome} via ${BRAND.nome}.`
        : "Você recebeu este e-mail porque um escritório criou seu acesso ao Pilar Campo.",
      hero: {
        titulo: html`Seu acesso ao ${em("Pilar Campo")}`,
        lead: html`Olá, ${strong(nome)}. ${quem} criou seu acesso para registrar o dia da obra pelo celular. Clique no
        botão abaixo para escolher sua senha.`,
      },
      content: [
        card([kv("E-mail", email)], { mt: 0 }),
        button("Definir minha senha", conviteUrl),
        callout("Este link expira em 72 horas e só pode ser usado uma vez.", "info"),
      ],
    }),
  };
}

/** "Esqueci a senha" pedido pela própria pessoa no Portal do Cliente ou no Pilar Campo. */
export function templateNovaSenhaConvidado(params: {
  nome: string;
  produto: string;
  link: string;
  empresaNome?: string;
}): EmailTemplate {
  const { nome, produto, link, empresaNome } = params;
  return {
    subject: `Criar uma senha nova no ${produto}`,
    html: shell({
      preview: `Link para criar sua senha nova no ${produto}`,
      footerNote: empresaNome
        ? `Acesso criado por ${empresaNome} via ${BRAND.nome}.`
        : "Você recebeu este e-mail porque alguém pediu uma senha nova para o seu acesso.",
      hero: {
        titulo: html`Crie sua ${em("senha nova")}`,
        lead: html`Olá, ${strong(nome)}. Recebemos um pedido de senha nova para o seu acesso ao ${strong(produto)}.`,
      },
      content: [
        button("Criar senha nova", link),
        callout("Este link vale por 1 hora e só pode ser usado uma vez.", "info"),
        small(html`Não foi você? Pode ignorar este e-mail: sua senha atual continua valendo.`, { mt: 24 }),
      ],
    }),
  };
}

export function templatePropostaEnvio(params: {
  nomeCliente: string;
  tituloProposta: string;
  empresaNome: string;
  mensagem?: string;
}): EmailTemplate {
  const { nomeCliente, tituloProposta, empresaNome, mensagem } = params;
  return {
    subject: tituloProposta,
    html: shell({
      preview: `${tituloProposta}, enviada por ${empresaNome}`,
      footerNote: `Você recebeu esta proposta de ${empresaNome} via ${BRAND.nome}.`,
      hero: {
        titulo: html`Sua ${em("proposta")} chegou`,
        lead: html`Olá, ${strong(nomeCliente)}. ${strong(empresaNome)} enviou uma proposta para você. O documento está
        anexo a este e-mail.`,
      },
      content: [
        card([kv("Proposta", tituloProposta)], { mt: 0 }),
        ...(mensagem ? [paragraph(multiline(mensagem), { mt: 24 })] : []),
        divider(),
        small(html`Dúvidas? Responda este e-mail: ele vai direto para ${strong(empresaNome)}.`, { mt: 0 }),
      ],
    }),
  };
}
