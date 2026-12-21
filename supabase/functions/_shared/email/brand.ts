/**
 * Marca do e-mail: ÚNICO lugar onde nome, logo, fonte, cor, domínio e remetente
 * aparecem (ADR 0039). Rebrand = mexer aqui e trocar os PNGs em public/email/.
 *
 * O e-mail usa a mesma identidade da landing: fonte Geist, paisagem de morros
 * verdes da hero, botão em pílula verde com tinta escura. Cores são o espelho em
 * hex de `src/styles/tokens.css` (e-mail não lê CSS var); o comentário ao lado de
 * cada uma diz qual token ela espelha.
 */

const appUrl = (Deno.env.get("APP_URL") ?? "https://app.pilarsoft.com.br").replace(/\/$/, "");
// Site público: usado para link de app (/cliente, etc). NÃO usar para hospedar
// asset de e-mail: ver ASSET_HOST abaixo.
const siteUrl = (Deno.env.get("PUBLIC_SITE_URL") ?? "https://www.pilarsoft.com.br").replace(/\/$/, "");

/**
 * Host dos assets estáticos do e-mail (logo, faixa de morros, fontes).
 *
 * SEMPRE a produção, mesmo quando o e-mail é disparado por staging: são ativos
 * de marca, idênticos nos dois ambientes, e staging/preview da Vercel fica
 * atrás de Deployment Protection (SSO). Uma imagem de e-mail é buscada pelo
 * servidor do provedor (Gmail, Apple Mail), sem sessão de navegador nenhuma —
 * contra um host protegido, o pedido cai no login da Vercel e a imagem quebra
 * pra QUALQUER destinatário, sempre, não só em teste. `EMAIL_ASSET_HOST`
 * sobrescreve só se um dia existir um host dedicado pra isso.
 */
const assetHost = (Deno.env.get("EMAIL_ASSET_HOST") ?? "https://www.pilarsoft.com.br").replace(/\/$/, "");

export const BRAND = {
  nome: "Pilar",
  dominio: "pilarsoft.com.br",
  appUrl,
  siteUrl,
  /** Remetente padrão. Formato "Nome <endereco>". */
  from: Deno.env.get("RESEND_FROM") ?? "Pilar <no-reply@pilarsoft.com.br>",
  /**
   * Remetente por finalidade (só e-mail da classe plataforma). Cada um é opt-in por secret:
   * sem `RESEND_FROM_<FINALIDADE>` cai em `from`, então nada muda até o endereço ser
   * validado no Resend (SPF/DKIM/DMARC e recebimento) e o secret ser posto.
   * Ver docs/operations/EMAILS.md.
   */
  remetentes: {
    autenticacao: Deno.env.get("RESEND_FROM") ?? "Pilar <no-reply@pilarsoft.com.br>",
    notificacao: Deno.env.get("RESEND_FROM_NOTIFICACOES") || undefined,
    cobranca: Deno.env.get("RESEND_FROM_COBRANCA") || undefined,
    suporte: Deno.env.get("RESEND_FROM_SUPORTE") || undefined,
  },
  /** Caixa que recebe resposta dos e-mails de plataforma. Vazio = sem reply-to. */
  replyTo: Deno.env.get("RESEND_REPLY_TO") ?? "",
  /**
   * Símbolo em PNG 3x (apps/marketing/public/email/logo-v4.png, 96px). SVG não entra em <img> de
   * e-mail (Gmail bloqueia). Versionar o nome ao trocar de logo.
   */
  logoUrl: Deno.env.get("EMAIL_LOGO_URL") ?? `${assetHost}/email/logo-v4.png`,
  /** Faixa de morros da hero, 1200x225 (apps/marketing/public/email/wave-v1.png), servida a 600px. */
  waveUrl: Deno.env.get("EMAIL_WAVE_URL") ?? `${assetHost}/email/wave-v1.png`,
} as const;

/**
 * Paleta do e-mail, tema claro. Hex espelhando tokens.css (Paper + Ink, verde
 * como acento). `CD` logo abaixo é o par escuro: mesmas chaves, outro valor.
 */
export const C = {
  // Superfícies
  bg: "#F2F2F2", // fundo fora do card (um passo abaixo de --c-paper-100)
  card: "#FFFFFF", // --c-paper-0
  surface: "#FAFAFA", // --c-paper-50, rodapé e cards internos
  muted: "#F0F0F0", // --c-paper-200, bloco de código
  // Céu da hero: topo da faixa de ondas. A imagem começa nesta cor exata.
  sky: "#EFF9FB", // hsl(190 60% 96%), o stop de 62% do gradiente da hero
  // Bordas
  border: "#E5E7EB", // --border-default
  borderSubtle: "#EDEDED",
  // Texto
  ink: "#1A1A1A", // --text-ink
  inkSoft: "#3D3D3D", // --text-ink-soft
  textMuted: "#6B7280", // --text-muted
  textDisabled: "#9CA3AF", // --text-disabled
  // Marca
  brand: "#A6EC88", // --brand-accent (#A4EC86 arredondado no HSL do token)
  brandHover: "#93E370",
  brandSoft: "#E2F6DA", // --brand-accent-soft
  brandStrong: "#366B1F", // --modulo-gestao-strong, verde que passa AA como texto
  // Semânticas
  negative: "#DE2121", // --c-red-600
  negativeSoft: "#FDECEC",
  warning: "#B35309", // --c-amber-700
  warningSoft: "#FFF8EB",
  info: "#1D4FD8", // --c-blue-700
  infoSoft: "#EEF4FF",
  positive: "#157F3C", // --c-green-700
  positiveSoft: "#F1FCF4", // --c-green-50
  // Módulos (chips de categoria na landing)
  moduloGestao: "#E2F6DA",
  moduloGestaoStrong: "#366B1F",
  moduloProjetos: "#D0E3F6",
  moduloProjetosStrong: "#295485",
  moduloObra: "#F7DDBF",
  moduloObraStrong: "#884E1C",
} as const;

/**
 * Par escuro de `C`, mesmas chaves. Existe porque o Outlook novo e o Windows
 * Mail reprocessam e-mail em dark mode por conta própria, ignorando
 * `color-scheme: light`, e o resultado dessa reescrita automática (cinza sujo,
 * contraste ruim) é pior que assumir o controle: `shell()` declara os dois
 * temas via `@media (prefers-color-scheme: dark)` e o cliente aplica O NOSSO
 * escuro, não o dele. Gmail e Apple Mail continuam mostrando o claro, que é o
 * padrão deles quando o e-mail declara suporte aos dois.
 */
type Palette = Record<keyof typeof C, string>;

export const CD: Palette = {
  bg: "#0D0D0D",
  card: "#161616",
  surface: "#1C1C1C",
  muted: "#242424",
  sky: "#182015", // hero escuro: mesma família do verde da marca, bem escurecida
  border: "rgba(255,255,255,0.12)",
  borderSubtle: "rgba(255,255,255,0.08)",
  ink: "#F5F5F5",
  inkSoft: "#D4D4D4",
  textMuted: "#9CA3AF",
  textDisabled: "#6B7280",
  brand: "#A6EC88", // verde funciona igual nos dois temas, alto contraste no escuro
  brandHover: "#B8F29E",
  brandSoft: "rgba(166,236,136,0.14)",
  brandStrong: "#A6EC88", // no escuro o texto verde é o próprio brand, não a variante AA do claro
  negative: "#F87171",
  negativeSoft: "rgba(248,113,113,0.12)",
  warning: "#FBBF24",
  warningSoft: "rgba(251,191,36,0.12)",
  info: "#60A5FA",
  infoSoft: "rgba(96,165,250,0.12)",
  positive: "#4ADE80",
  positiveSoft: "rgba(74,222,128,0.12)",
  moduloGestao: "rgba(166,236,136,0.14)",
  moduloGestaoStrong: "#A6EC88",
  moduloProjetos: "rgba(96,165,250,0.14)",
  moduloProjetosStrong: "#93C5FD",
  moduloObra: "rgba(251,146,60,0.14)",
  moduloObraStrong: "#FDBA74",
} as const;

/**
 * Geist, a mesma da landing, autohospedada no site (sem fonts.googleapis.com,
 * regra da SPEC 043). Apple Mail, iOS Mail e Outlook macOS renderizam a Geist;
 * Gmail e Outlook Windows ignoram @font-face e caem no fallback do sistema, que
 * é uma grotesca neutra do mesmo desenho. EMAIL_FONT_CSS troca isto no preview
 * (lá a fonte entra embutida, para a revisão visual ser fiel). Serve de
 * `assetHost` (produção), pelo mesmo motivo do logo/faixa de morros acima.
 */
export const FONT_FACE_CSS =
  Deno.env.get("EMAIL_FONT_CSS") ??
  `@font-face{font-family:'Geist';font-style:normal;font-weight:100 900;font-display:swap;src:url('${assetHost}/fonts/geist-variable.woff2') format('woff2');}
@font-face{font-family:'Geist';font-style:italic;font-weight:100 900;font-display:swap;src:url('${assetHost}/fonts/geist-variable-italic.woff2') format('woff2');}`;

export const FONT = "'Geist','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const MONO = "'Geist Mono','SFMono-Regular',Menlo,Consolas,'Courier New',monospace";
