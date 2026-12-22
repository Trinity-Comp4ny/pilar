// Roda com: deno test --no-check --allow-env --allow-read supabase/functions/_shared/email
//
// O que importa aqui: (1) nenhum dado de entrada vira HTML sem escape, em NENHUM
// template; (2) o client falha alto sem chave e respeita dry-run; (3) remetente e
// reply-to por classe; (4) text/plain sai do HTML; (5) nenhum HTML de e-mail fora do módulo.

import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "https://deno.land/std@0.168.0/testing/asserts.ts";

Deno.env.set("EMAIL_DRY_RUN", "true");
Deno.env.set("APP_URL", "https://app.test");
Deno.env.set("RESEND_FROM", "Pilar <no-reply@test.dev>");
Deno.env.delete("RESEND_REPLY_TO");

const { escapeHtml, html, htmlToText, multiline, raw } = await import("./html.ts");
const {
  chaveIdempotencia,
  ehConflitoDeIdempotencia,
  ehDominioReservado,
  fromAddress,
  resolveFrom,
  resolveReplyTo,
  sendEmail,
} = await import("./client.ts");
const { BRAND } = await import("./brand.ts");
const T = await import("./index.ts");
const N = await import("./templates/notificacoes.ts");

const XSS = `<img src=x onerror="alert(1)">`;
const XSS_ESCAPED = escapeHtml(XSS);

// ---------------------------------------------------------------------------
// html.ts
// ---------------------------------------------------------------------------

Deno.test("escapeHtml escapa os 5 caracteres", () => {
  assertEquals(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

Deno.test("html`` escapa interpolação comum e preserva Html", () => {
  const out = html`<p>${"<b>"}${raw("<i>ok</i>")}</p>`.value;
  assertEquals(out, "<p>&lt;b&gt;<i>ok</i></p>");
});

Deno.test("multiline escapa antes de trocar quebra de linha", () => {
  assertEquals(multiline("a<b\nc").value, "a&lt;b<br/>c");
});

Deno.test("htmlToText extrai texto e links legíveis", () => {
  const text = htmlToText(
    `<html><head><style>p{}</style></head><body><p>Olá, <strong>Ana</strong>.</p><a href="https://x.dev/a">Abrir</a><br/>fim &amp; tal</body></html>`
  );
  assertEquals(text, "Olá, Ana.\nAbrir: https://x.dev/a\nfim & tal");
});

// ---------------------------------------------------------------------------
// Templates: nenhum campo entra sem escape
// ---------------------------------------------------------------------------

const empresaX = XSS;

const casos: Array<[string, () => { subject: string; html: string }]> = [
  ["convite", () => T.templateConviteUsuario("https://l", XSS)],
  ["boas-vindas-conta", () => T.templateBoasVindasCriarConta("https://l", XSS)],
  [
    "boas-vindas",
    () =>
      T.templateBoasVindasAssinatura({
        nome: XSS,
        empresaNome: XSS,
        planoNome: XSS,
        ciclo: "monthly",
        emailAcesso: XSS,
      }),
  ],
  ["recuperacao", () => T.templateRecuperacaoSenha(`https://l?x=${XSS}`)],
  ["magic", () => T.templateMagicLink(`https://l?x=${XSS}`)],
  ["confirmacao", () => T.templateConfirmacaoCadastro(`https://l?x=${XSS}`)],
  [
    "mensagem-manual",
    () => T.templateMensagemManual({ assunto: XSS, mensagem: `linha1\n${XSS}`, empresaNome: empresaX }),
  ],
  [
    "cobranca",
    () =>
      T.templateCobrancaDireta({
        clienteNome: XSS,
        empresaNome: empresaX,
        descricao: XSS,
        valorFormatado: XSS,
        dataVencimento: XSS,
        vencida: true,
        pixChave: XSS,
        pixInstrucoes: XSS,
      }),
  ],
  [
    "portal",
    () =>
      T.templateAcessoPortalCliente({
        nomeCliente: XSS,
        email: XSS,
        conviteUrl: "https://l",
        empresaNome: empresaX,
      }),
  ],
  [
    "comprovante recusado",
    () =>
      T.templateConferenciaPagamento({
        nomeCliente: XSS,
        empresaNome: empresaX,
        projetoNome: XSS,
        descricao: XSS,
        valorFormatado: XSS,
        faltaFormatado: XSS,
        pagoEm: XSS,
        motivoRecusa: XSS,
        portalUrl: "https://l",
      }),
  ],
  [
    "convite-campo",
    () =>
      T.templateConviteAcessoCampo({
        nome: XSS,
        email: XSS,
        conviteUrl: "https://l",
        empresaNome: empresaX,
      }),
  ],
  [
    "proposta",
    () => T.templatePropostaEnvio({ nomeCliente: XSS, tituloProposta: XSS, empresaNome: empresaX, mensagem: XSS }),
  ],
  ["trial", () => T.templateTrialAviso({ empresaNome: XSS, daysLeft: 3, billingUrl: "https://l" })],
  ["trial expirado", () => T.templateTrialExpirado({ empresaNome: XSS, billingUrl: "https://l" })],
  [
    "aviso plataforma",
    () =>
      T.templateAvisoPlataforma({
        titulo: XSS,
        mensagem: XSS,
        empresaNome: XSS,
        enviadoEm: XSS,
        url: "https://l",
        dicaResposta: XSS,
      }),
  ],
  [
    "aviso legal",
    () =>
      T.templateAvisoLegal({
        nome: XSS,
        assunto: XSS,
        titulo: XSS,
        lead: XSS,
        itens: [XSS, XSS],
        vigencia: XSS,
        link: "https://l",
        linkLabel: XSS,
        rodape: XSS,
      }),
  ],
  [
    "feedback recebido",
    () =>
      T.templateFeedbackRecebido({
        tipo: "sugestao",
        titulo: XSS,
        descricao: XSS,
        autor: XSS,
        empresaNome: XSS,
        rota: XSS,
        temPrint: true,
        enviadoEm: XSS,
        painelUrl: "https://l",
      }),
  ],
  [
    "lgpd",
    () =>
      T.templateLgpdExclusaoDados({
        adminNome: XSS,
        empresaNome: XSS,
        solicitanteEmail: XSS,
        solicitanteNome: XSS,
        motivo: XSS,
        requestedAt: XSS,
        adminPanelUrl: "https://l",
        requestId: XSS,
      }),
  ],
  ["lgpd exportação pronta", () => T.templateLgpdExportacaoPronta({ nome: XSS, link: "https://l", validoAte: XSS })],
  ["lgpd exclusão concluída", () => T.templateLgpdExclusaoConcluida({ nome: XSS })],
  ["lgpd exclusão recusada", () => T.templateLgpdExclusaoRecusada({ nome: XSS, motivo: XSS })],
  [
    "lgpd exportação",
    () =>
      T.templateLgpdExportacaoDados({
        empresaNome: XSS,
        solicitanteEmail: XSS,
        solicitanteNome: XSS,
        requestedAt: XSS,
        requestId: XSS,
      }),
  ],
  [
    "notificacoes",
    () =>
      T.templateNotificacoes({
        nome: XSS,
        modo: "semanal",
        totalOculto: 2,
        gerenciarUrl: "https://l/g",
        sinoUrl: "https://l/s",
        itens: [
          {
            categoria: "financeiro",
            severidade: "high",
            titulo: XSS,
            mensagem: XSS,
            url: "https://l/i",
            criadoEm: new Date().toISOString(),
          },
        ],
      }),
  ],
];

for (const [nome, build] of casos) {
  Deno.test(`template ${nome}: escapa todo dado de entrada`, () => {
    const { subject, html: out } = build();
    assert(!out.includes(XSS), `HTML cru vazou em ${nome}`);
    assertStringIncludes(out, XSS_ESCAPED);
    assert(subject.length > 0);
    assertStringIncludes(out, "<!DOCTYPE html>");
    assertStringIncludes(out, 'color-scheme" content="light dark"');
    // identidade da landing: Geist declarada, faixa de morros e botão/pílula verde
    assertStringIncludes(out, "font-family:'Geist'");
    assertStringIncludes(out, "/email/wave-v1.png");
  });
}

Deno.test("e-mail de escritório nomeia a empresa no texto e no rodapé, sem logo de terceiro", () => {
  const { html: out } = T.templateCobrancaDireta({
    clienteNome: "Construtora Horizonte",
    empresaNome: "Meridiana Engenharia",
    descricao: "d",
    valorFormatado: "R$ 1,00",
    dataVencimento: "01/01/2026",
    vencida: false,
  });
  assertStringIncludes(out, "Meridiana Engenharia</strong> enviou esta cobrança");
  assertStringIncludes(out, "Você recebeu esta cobrança de Meridiana Engenharia via Pilar.");
  // o único <img> além da faixa de morros é o símbolo da Pilar
  const imgs = [...out.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  assertEquals(imgs.length, 2);
  assert(
    imgs.every((src) => src.includes("/email/")),
    `img inesperada: ${imgs.join(", ")}`
  );
});

// ---------------------------------------------------------------------------
// Notificações: agrupamento, assunto, limite
// ---------------------------------------------------------------------------

type NotifItem = import("./templates/notificacoes.ts").NotifItem;
const item = (categoria: string, severidade = "medium", titulo = "t"): NotifItem => ({
  categoria,
  severidade,
  titulo,
  mensagem: null,
  url: "https://l",
  criadoEm: new Date().toISOString(),
});

Deno.test("agruparPorCategoria segue a ordem fixa e junta desconhecidas em sistema", () => {
  const g = N.agruparPorCategoria([item("tarefa"), item("obra"), item("financeiro"), item("xyz"), item("obra")]);
  assertEquals(
    g.map((x) => [x.categoria, x.itens.length]),
    [
      ["financeiro", 1],
      ["obra", 2],
      ["tarefa", 1],
      ["sistema", 1],
    ]
  );
});

Deno.test("assunto: imediato com 1 item usa o título; semanal conta total incluindo ocultos", () => {
  assertEquals(
    N.assuntoNotificacoes({
      modo: "imediato",
      itens: [item("financeiro", "high", "Orçamento excedido")],
      totalOculto: 0,
    }),
    "Orçamento excedido"
  );
  assertEquals(
    N.assuntoNotificacoes({ modo: "imediato", itens: [item("financeiro"), item("obra")], totalOculto: 0 }),
    "2 alertas importantes na Pilar"
  );
  assertEquals(
    N.assuntoNotificacoes({ modo: "semanal", itens: [item("financeiro")], totalOculto: 4 }),
    "Seu resumo da semana: 5 pendências"
  );
});

Deno.test("assunto: menção com 1 item usa o título; com várias conta as menções", () => {
  assertEquals(
    N.assuntoNotificacoes({
      modo: "mencao",
      itens: [item("projeto", "medium", 'Ana marcou você em "Ponte X"')],
      totalOculto: 0,
    }),
    'Ana marcou você em "Ponte X"'
  );
  assertEquals(
    N.assuntoNotificacoes({ modo: "mencao", itens: [item("projeto"), item("tarefa")], totalOculto: 0 }),
    "2 menções para você na Pilar"
  );
});

Deno.test("e-mail de menção explica a marcação e linka o comentário", () => {
  const { html: out } = T.templateNotificacoes({
    nome: "Lia",
    modo: "mencao",
    totalOculto: 0,
    gerenciarUrl: "https://l/gerenciar",
    sinoUrl: "https://l/sino",
    itens: [{ ...item("projeto", "medium", 'Ana marcou você em "Ponte X"'), url: "https://l/projetos/1?comentario=9" }],
  });
  assertStringIncludes(out, "Alguém marcou você numa conversa");
  assertStringIncludes(out, "https://l/projetos/1?comentario=9");
  assertStringIncludes(out, "marca você com @");
});

Deno.test("resposta de chamado não sai como alerta", () => {
  const { html: out } = T.templateNotificacoes({
    nome: "Lia",
    modo: "imediato",
    totalOculto: 0,
    gerenciarUrl: "https://l/gerenciar",
    sinoUrl: "https://l/sino",
    itens: [{ ...item("sistema", "high", "Nova resposta no chamado CH-1"), url: "https://l/meus-chamados?chamado=1" }],
  });
  assertStringIncludes(out, "Responderam seu");
  assertStringIncludes(out, "https://l/meus-chamados?chamado=1");
  assertEquals(out.includes("Um alerta"), false);
});

Deno.test("severidadeTone: high/critical negativo, medium aviso, low neutro", () => {
  assertEquals(N.severidadeTone("critical"), "negative");
  assertEquals(N.severidadeTone("high"), "negative");
  assertEquals(N.severidadeTone("medium"), "warning");
  assertEquals(N.severidadeTone("low"), "neutral");
});

Deno.test("resumo semanal mostra 'E mais N' quando há ocultos e link de gerenciar", () => {
  const { html: out } = T.templateNotificacoes({
    nome: null,
    modo: "semanal",
    totalOculto: 5,
    gerenciarUrl: "https://l/gerenciar",
    sinoUrl: "https://l/sino",
    itens: [item("projeto")],
  });
  assertStringIncludes(out, "E mais");
  assertStringIncludes(out, "https://l/gerenciar");
  assertStringIncludes(out, "Gerenciar notificações por e-mail");
});

// ---------------------------------------------------------------------------
// client.ts
// ---------------------------------------------------------------------------

Deno.test("fromAddress extrai o endereço", () => {
  assertEquals(fromAddress("Pilar <no-reply@test.dev>"), "no-reply@test.dev");
  assertEquals(fromAddress("no-reply@test.dev"), "no-reply@test.dev");
});

Deno.test("resolveFrom: escritório vira '<Empresa> via Pilar' no mesmo endereço", () => {
  assertEquals(resolveFrom({ classe: "plataforma" }), "Pilar <no-reply@test.dev>");
  assertEquals(
    resolveFrom({ classe: "escritorio", empresa: { nome: 'Meridiana "Eng" <x>' } }),
    '"Meridiana Eng x via Pilar" <no-reply@test.dev>'
  );
});

Deno.test("resolveFrom: finalidade usa o remetente próprio só quando o secret existe", () => {
  const original = { ...BRAND.remetentes };
  try {
    // Sem secret: tudo cai no remetente padrão.
    assertEquals(resolveFrom({ classe: "plataforma", finalidade: "cobranca" }), "Pilar <no-reply@test.dev>");
    (BRAND.remetentes as Record<string, string | undefined>).notificacao = "Pilar <notificacoes@test.dev>";
    (BRAND.remetentes as Record<string, string | undefined>).cobranca = "Pilar <cobranca@test.dev>";
    assertEquals(resolveFrom({ classe: "plataforma", finalidade: "cobranca" }), "Pilar <cobranca@test.dev>");
    // Sem finalidade, o tipo decide.
    assertEquals(resolveFrom({ classe: "plataforma", tipo: "notificacao_semanal" }), "Pilar <notificacoes@test.dev>");
    assertEquals(
      resolveFrom({ classe: "plataforma", tipo: "aviso_ultra_admin_feedback" }),
      "Pilar <notificacoes@test.dev>"
    );
    assertEquals(resolveFrom({ classe: "plataforma", tipo: "auth_recovery" }), "Pilar <no-reply@test.dev>");
    // Escritório não muda: mesmo endereço padrão, nome do escritório.
    assertEquals(
      resolveFrom({ classe: "escritorio", tipo: "notificacao_x", empresa: { nome: "Eng" } }),
      '"Eng via Pilar" <no-reply@test.dev>'
    );
  } finally {
    Object.assign(BRAND.remetentes, original);
  }
});

Deno.test("resolveReplyTo: explícito > e-mail da empresa > padrão da plataforma (vazio = undefined)", () => {
  assertEquals(
    resolveReplyTo({ classe: "escritorio", empresa: { nome: "X", email: "contato@x.dev" } }),
    "contato@x.dev"
  );
  assertEquals(
    resolveReplyTo({ classe: "escritorio", empresa: { nome: "X", email: "contato@x.dev" }, replyTo: "outro@x.dev" }),
    "outro@x.dev"
  );
  assertEquals(resolveReplyTo({ classe: "plataforma" }), undefined);
});

Deno.test("domínio reservado é reconhecido sem pegar domínio real", () => {
  for (const e of ["a@pilar.test", "a@email.example", "a@example.com", "a@sub.example.org", "A@X.INVALID"]) {
    assert(ehDominioReservado(e), e);
  }
  for (const e of ["a@pilarsoft.com.br", "a@test.dev", "a@myexample.com", "test@gmail.com", "a@contest.com"]) {
    assert(!ehDominioReservado(e), e);
  }
});

Deno.test("sendEmail pula destinatário de domínio reservado", async () => {
  const r = await sendEmail({ classe: "plataforma", tipo: "t", to: "a@pilar.test", subject: "s", html: "<p>x</p>" });
  assertEquals(r, { ok: false, skipped: "suprimido", envioId: null });
});

Deno.test("sendEmail em dry-run não envia e devolve skipped", async () => {
  const r = await sendEmail({ classe: "plataforma", tipo: "t", to: "a@b.c", subject: "s", html: "<p>x</p>" });
  assertEquals(r, { ok: false, skipped: "dry_run", envioId: null });
});

Deno.test("sendEmail escritório sem empresa lança", async () => {
  await assertRejects(
    () => sendEmail({ classe: "escritorio", tipo: "t", to: "a@b.c", subject: "s", html: "<p>x</p>" }),
    Error,
    "exige `empresa`"
  );
});

// ---------------------------------------------------------------------------
// Fronteira: nenhum HTML de e-mail fora do módulo (ADR 0039)
// ---------------------------------------------------------------------------

Deno.test({
  name: "nenhuma edge function monta HTML de e-mail ou chama o Resend fora de _shared/email/",
  permissions: { read: true, env: true },
  fn: async () => {
    const root = new URL("../../", import.meta.url);
    const ofensores: string[] = [];
    async function walk(dir: URL) {
      for await (const e of Deno.readDir(dir)) {
        const p = new URL(e.name + (e.isDirectory ? "/" : ""), dir);
        if (e.isDirectory) {
          if (e.name === "email" && dir.pathname.endsWith("/_shared/")) continue;
          await walk(p);
        } else if (e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")) {
          const src = await Deno.readTextFile(p);
          const isHealth = p.pathname.endsWith("/_shared/healthcheck.ts");
          if (/<!DOCTYPE html|<html[\s>]/i.test(src) || (!isHealth && src.includes("api.resend.com/emails"))) {
            ofensores.push(p.pathname.split("/functions/")[1]);
          }
        }
      }
    }
    await walk(root);
    assertEquals(ofensores, [], `HTML de e-mail fora do módulo: ${ofensores.join(", ")}`);
  },
});

// ---------------------------------------------------------------------------
// Identidade da marca no shell (landing traduzida para e-mail)
// ---------------------------------------------------------------------------

Deno.test("botão é pílula verde com tinta escura e seta, nunca verde no texto no tema claro", () => {
  const { html: out } = T.templateMagicLink("https://l");
  assertStringIncludes(out, "background-color:#A6EC88");
  assertStringIncludes(out, "border-radius:999px");
  assertStringIncludes(out, "&rarr;");
  // Fora do bloco <style> (que carrega o override do tema escuro, onde verde
  // vira texto de propósito, ver brand.ts CD.brandStrong), a regra vale sempre.
  const semStyle = out.replace(/<style>[\s\S]*?<\/style>/, "");
  assert(!/[^-]color:#A6EC88/.test(semStyle), "verde não pode ser cor de texto no tema claro (regra da marca)");
});

Deno.test("cabeçalho de plataforma usa peso 500 no wordmark, não negrito", () => {
  const { html: out } = T.templateRecuperacaoSenha("https://l");
  assertStringIncludes(out, "font-weight:500;color:#1A1A1A;letter-spacing:-0.025em");
  assert(!out.includes("font-weight:700"), "wordmark não usa 700");
});

Deno.test("rodapé mostra o domínio como link para o site", () => {
  const { html: out } = T.templateConfirmacaoCadastro("https://l");
  assertStringIncludes(out, 'href="https://www.pilarsoft.com.br"');
  assertStringIncludes(out, "pilarsoft.com.br</a>");
});

Deno.test("copy não usa 'no Pilar' nem 'Entrar no Pilar'", () => {
  const amostras = [
    T.templateMagicLink("https://l").html,
    T.templateConviteUsuario("https://l", "Ana").html,
    T.templateTrialAviso({ empresaNome: "X", daysLeft: 3, billingUrl: "https://l" }).html,
    T.templateTrialExpirado({ empresaNome: "X", billingUrl: "https://l" }).html,
    T.templateNotificacoes({
      nome: "Ana",
      modo: "semanal",
      itens: [item("projeto")],
      totalOculto: 1,
      gerenciarUrl: "https://l/g",
      sinoUrl: "https://l/s",
    }).html,
  ];
  for (const out of amostras) {
    assert(!/no Pilar/.test(out), `copy com "no Pilar": ${out.match(/.{0,40}no Pilar.{0,20}/)?.[0]}`);
  }
  assertStringIncludes(T.templateMagicLink("https://l").html, ">Entrar&nbsp;&nbsp;&rarr;<");
});

// ---------------------------------------------------------------------------
// Assets de e-mail sempre em produção, nunca no domínio de staging (achado em
// staging real 08/09: PUBLIC_SITE_URL apontando pra um preview da Vercel deixa
// logo/faixa de morros/fonte quebrados pra QUALQUER destinatário, porque o
// provedor de e-mail busca a imagem sem sessão de navegador, e cai no login
// SSO da Vercel. Assets de marca são os mesmos nos dois ambientes: hospedar em
// produção, que é público, resolve pra sempre, independente do palpite de URL
// de cada ambiente novo.
// ---------------------------------------------------------------------------

Deno.test("logo, faixa de morros e fonte ignoram PUBLIC_SITE_URL de ambiente e usam produção", async () => {
  const envAntes = Deno.env.get("PUBLIC_SITE_URL");
  Deno.env.set("PUBLIC_SITE_URL", "https://staging-preview-que-pode-nao-existir.vercel.app");
  try {
    const mod = await import(`./brand.ts?cachebust=${crypto.randomUUID()}`);
    assertStringIncludes(mod.BRAND.logoUrl, "https://www.pilarsoft.com.br/email/logo-v4.png");
    assertStringIncludes(mod.BRAND.waveUrl, "https://www.pilarsoft.com.br/email/wave-v1.png");
    assertStringIncludes(mod.FONT_FACE_CSS, "https://www.pilarsoft.com.br/fonts/geist-variable.woff2");
    assertEquals(mod.BRAND.siteUrl, "https://staging-preview-que-pode-nao-existir.vercel.app");
  } finally {
    if (envAntes === undefined) Deno.env.delete("PUBLIC_SITE_URL");
    else Deno.env.set("PUBLIC_SITE_URL", envAntes);
  }
});

Deno.test("tema escuro: media query declarada e cobre fundo, card, texto e um tom semântico", () => {
  const { html: out } = T.templateNotificacoes({
    nome: "Ana",
    modo: "semanal",
    itens: [
      {
        categoria: "financeiro",
        severidade: "high",
        titulo: "t",
        mensagem: null,
        url: "https://l",
        criadoEm: new Date().toISOString(),
      },
    ],
    totalOculto: 0,
    gerenciarUrl: "https://l/g",
    sinoUrl: "https://l/s",
  });
  assertStringIncludes(out, "@media (prefers-color-scheme: dark)");
  assertStringIncludes(out, "color-scheme: light dark");
  assertStringIncludes(out, ".pe-bg{background-color:#0D0D0D !important}");
  assertStringIncludes(out, ".pe-card{background-color:#161616");
  assertStringIncludes(out, ".pe-ink{color:#F5F5F5 !important}");
  assertStringIncludes(out, ".pe-tone-negative-fg{color:#F87171 !important}");
  // A faixa de morros é ativo fixo (sem versão escura): some no tema escuro.
  assertStringIncludes(out, ".pe-wave{display:none !important}");
  assertStringIncludes(out, 'class="pe-wave"');
});

Deno.test(
  "tema escuro: cobre também o mecanismo do Outlook novo/Windows Mail (data-ogsc/data-ogsb), fora da media query",
  () => {
    const { html: out } = T.templateRecuperacaoSenha("https://l");
    assertStringIncludes(out, "[data-ogsc] .pe-sky, [data-ogsb] .pe-sky");
    assertStringIncludes(out, "[data-ogsc] .pe-ink, [data-ogsb] .pe-ink");
    // O Outlook novo/Windows Mail não avaliam @media pra e-mail: a regra
    // data-ogsc/data-ogsb precisa existir FORA do bloco @media, não só dentro.
    const fimDoMedia = out.indexOf("@media (prefers-color-scheme: dark)");
    const fechaChave = out.indexOf("}\n  [data-ogsc]", fimDoMedia);
    assert(fechaChave > fimDoMedia, "regra data-ogsc não está fora do bloco @media");
  }
);

Deno.test("cobrança com abertura própria escapa o texto e usa o assunto da etapa", () => {
  const t = T.templateCobrancaDireta({
    clienteNome: "Cliente",
    empresaNome: "Escritório",
    descricao: "Parcela 2",
    valorFormatado: "R$ 1,00",
    dataVencimento: "01/01/2026",
    vencida: true,
    abertura: "Olá <script>alert(1)</script>\nSegunda linha",
    assunto: "Parcela 2 do Projeto X, vencida em 01/01",
  });
  assertEquals(t.subject, "Parcela 2 do Projeto X, vencida em 01/01");
  assert(!t.html.includes("<script>"), "script não pode passar");
  assertStringIncludes(t.html, "&lt;script&gt;");
  assertStringIncludes(t.html, "Segunda linha");
});

Deno.test("chaveIdempotencia separa staging de produção (mesma conta do Resend)", () => {
  const chave = "ops-resumo-2026-11-12-a@b.c";
  const prod = chaveIdempotencia(chave, "https://vepnsonbnsimqcsfcagm.supabase.co");
  const staging = chaveIdempotencia(chave, "https://rizaklgstyfrwgmdsldf.supabase.co");
  assertEquals(prod, `vepnsonbnsimqcsfcagm:${chave}`);
  assert(prod !== staging);
  assertEquals(chaveIdempotencia(chave, ""), `local:${chave}`);
  assertEquals(chaveIdempotencia("x".repeat(300), "https://abc.supabase.co").length, 256);
});

Deno.test("409 de idempotência do Resend é duplicado, não falha de envio", () => {
  const corpo = '{"name":"invalid_idempotent_request","statusCode":409}';
  assertEquals(ehConflitoDeIdempotencia(409, corpo), true);
  assertEquals(ehConflitoDeIdempotencia(409, '{"name":"concurrent_idempotent_requests"}'), false);
  assertEquals(ehConflitoDeIdempotencia(422, corpo), false);
});
