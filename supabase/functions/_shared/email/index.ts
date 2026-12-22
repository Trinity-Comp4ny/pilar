/**
 * Módulo de e-mail da Pilar (ADR 0039). Importar daqui, nunca dos arquivos internos:
 *   import { sendEmail, templateConviteUsuario } de ../_shared/email/index.ts (a partir da pasta da função).
 */

export { sendEmail, type EmailClasse, type EmailEmpresa, type SendEmailInput, type SendEmailResult } from "./client.ts";
export { BRAND } from "./brand.ts";
export { em } from "./layout.ts";
export type { EmailTemplate } from "./templates/types.ts";

export {
  templateConfirmacaoCadastro,
  templateConviteUsuario,
  templateBoasVindasCriarConta,
  templateMagicLink,
  templateRecuperacaoSenha,
} from "./templates/auth.ts";
export {
  templateAcessoPortalCliente,
  templateCobrancaDireta,
  templateConferenciaPagamento,
  templateConviteAcessoCampo,
  templateMensagemManual,
  templateMensagemPortal,
  templateNovaSenhaConvidado,
  templatePropostaEnvio,
  templateSolicitacaoCliente,
} from "./templates/escritorio.ts";
export {
  templateLgpdExclusaoConcluida,
  templateLgpdExclusaoDados,
  templateLgpdExclusaoRecusada,
  templateLgpdExportacaoDados,
  templateLgpdExportacaoPronta,
  templateTrialAviso,
  templateTrialExpirado,
  templateAtivarPlanoRecibo,
  templateBoasVindasAssinatura,
  templateRetencaoAviso,
  templateAvisoPlataforma,
  templateFeedbackRecebido,
  templateAvisoLegal,
} from "./templates/plataforma.ts";
export {
  MAX_ITENS_EMAIL,
  templateNotificacoes,
  type NotifCategoria,
  type NotificacoesParams,
  type NotifItem,
  type NotifSeveridade,
} from "./templates/notificacoes.ts";
