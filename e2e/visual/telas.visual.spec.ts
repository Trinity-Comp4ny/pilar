import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { TERMS_VERSION } from "../../src/lib/legalVersions";
import { aditivos, portalRpcs } from "../../scripts/dev-mock/seed.mjs";
import { fixarDiaDaSemana } from "./diaFixo";

/**
 * Regressão visual das telas mais usadas (plano de engenharia 2026-10, onda 2).
 *
 * Pega o que typecheck e teste de fluxo não pegam: CSS que desloca layout, card que
 * estoura, componente que some. Roda no job "E2E (Supabase local)" do CI, ANTES dos
 * specs de escrita, contra o banco recém-semeado (scripts/seed-demo.sql).
 *
 * O que muda sozinho de um dia pro outro (datas, "há N dias", valores do mês, linhas
 * de tabela) é mascarado. A máscara pinta a área mas mantém a posição, então
 * deslocamento de layout continua aparecendo.
 *
 * Mudou a tela de propósito? Atualize a referência no CI (ver e2e/visual/README.md).
 */

const MESES = "janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const TEXTO_VARIAVEL = new RegExp(
  [
    String.raw`\d{2}/\d{2}(/\d{2,4})?`, // datas
    // "12 out" (prazo na lista de tarefas): o seed gera prazos relativos a hoje, então o
    // dia muda a cada 24 h e a foto do dia anterior reprova. O ano só aparece quando o prazo
    // cai no ano seguinte (fim de dezembro), e sai junto.
    String.raw`\b\d{1,2}\s(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b(\s\d{4}\b)?`,
    String.raw`\bhá\s+(menos de\s+)?(um|\d+)`, // "venceu há 68 d", "Atualizado há menos de um minuto"
    String.raw`\b\d+\s?d\b`, // "em 12 d", "92d"
    String.raw`R\$\s?-?[\d.]+,\d{2}`, // dinheiro (soma do mês muda com o calendário)
    String.raw`\b(${MESES})\s+de\s+\d{4}`, // "outubro de 2026"
    String.raw`^\d+ de \d+$`, // contador de linhas "14 de 14"
    // Prazo relativo da lista de tarefas: o rótulo vira "Hoje", "Amanhã" ou "Ontem" conforme o dia.
    String.raw`(?<![A-Za-zÀ-ÿ])(Hoje|Ontem|Amanhã)(?![A-Za-zÀ-ÿ])`,
  ].join("|"),
  "i"
);

/**
 * O resumo semanal do Início (SPEC 121) é texto de IA, que muda a cada geração e muda a
 * altura do cabeçalho. A foto usa um resumo fixo; a geração em si é coberta por teste Deno
 * e pgTAP, não por pixel.
 */
async function fixarResumoSemanal(page: Page) {
  await page.route("**/rest/v1/rpc/get_resumo_semanal", (route) =>
    route.fulfill({
      json: {
        escopo: "empresa",
        semana_inicio: "2026-01-05",
        resumo: {
          conteudo: {
            manchete: "Dois projetos atrasados pedem atenção esta semana",
            destaques: [
              { tom: "atencao", texto: "Projetos com prazo vencido" },
              { tom: "positivo", texto: "Disciplinas entregues na semana passada" },
            ],
          },
          gerado_em: new Date().toISOString(),
        },
      },
    })
  );
}

/**
 * "Feito pela Pilar" lista o que as rotinas agendadas (pg_cron) fizeram: a lista muda com o
 * minuto em que o CI roda, e a referência do Início oscilava a cada execução (22/12).
 */
async function fixarHistoricoDosAgentes(page: Page) {
  await page.route("**/rest/v1/rpc/agentes_historico", (route) =>
    route.fulfill({
      json: [
        {
          id: "pedido-fixo",
          quando: new Date().toISOString(),
          servico: "confirmacao_tecnica",
          evento: "pedido",
          titulo: "Projeto Hidráulico",
          evidencia: { motivo: "sem_noticia" },
          autor: null,
          falha: false,
          link: null,
        },
      ],
    })
  );
}

function mascaras(page: Page) {
  return [
    // Saudação e data do cabeçalho do Início: mudam com a hora e o dia.
    page.getByTestId("hero-saudacao"),
    page.getByText(TEXTO_VARIAVEL),
    // Botão de data inteiro (DatePicker do prazo): mascarar só o texto deixava sobrar a
    // borda, porque a largura do texto muda com os dígitos do dia ("11/10" é mais
    // estreito que "28/10") e o seed gera datas relativas a hoje. O botão tem largura fixa.
    page.getByRole("button", { name: /\d{2}\/\d{2}\/\d{2,4}/ }),
    // Campo de data digitável (DatePicker): a data mora no value do input, que a troca
    // por "0000" não alcança (só mexe em nó de texto). Mascara o campo inteiro, que tem
    // largura fixa, então a caixa não muda com o dia.
    page.locator('[data-slot="date-picker"]'),
    // Tabela inteira, não só o corpo: a largura das colunas acompanha o conteúdo, que
    // muda com a data do seed, e o cabeçalho descia 1px de um dia para o outro. A
    // borda do card em volta continua na foto, então tabela que desloca ainda aparece.
    page.locator("table"),
    // Gráfico inteiro (Curva S): a linha e o marcador "Hoje" andam com a data do
    // calendário contra o seed, então a foto de um dia reprova no seguinte. O card em
    // volta continua na foto.
    page.locator(".recharts-responsive-container"),
    // Card de KPI inteiro: o valor estoura a caixa e passa por baixo do ícone (bug
    // conhecido do KPICard), então mascarar só o texto deixaria pedaço variável.
    page.getByRole("button", { name: /^(Recebido|Pago|A receber|A pagar)\b/i }),
  ];
}

/**
 * Troca o texto que muda com o calendário por um valor fixo ANTES da foto. A máscara pinta a
 * caixa do texto, e a largura dessa caixa muda com o dado ("2 nov" é mais estreito que
 * "28 out"): a referência gerada num dia reprovava no seguinte, só nas bordas da máscara
 * (CI de 26/10: tarefas e obra-detalhe, ~170 px). Texto fixo ocupa sempre o mesmo espaço.
 */
/**
 * Troca o texto variável por "0000" e CONTINUA trocando até a foto. Antes era uma
 * passada só: se o React redesenhasse um pedaço da tela depois dela (refetch,
 * remontagem do card), a data real voltava, a máscara a cobria com uma caixa sólida
 * e a foto diferia da referência. Foi o portal-dashboard no CI de 10/11: 3.074 px
 * nas três tentativas, as duas datas do card ("Início" e "Previsão"), verde de novo
 * 20 min depois sem mudança de código. O observer reaplica a troca em todo nó de
 * texto novo ou alterado, então a foto não depende de quando o React termina.
 */
async function fixarTextoVariavel(page: Page) {
  await page.evaluate(
    ([fonte, flags]) => {
      const regra = new RegExp(fonte, flags);
      const trocarNo = (no: Text) => {
        const atual = no.nodeValue ?? "";
        const novo = atual.replace(regra, "0000");
        // Só escreve quando muda: "0000" não casa com a regra, então o observer não entra em laço.
        if (novo !== atual) no.nodeValue = novo;
      };
      const trocarEm = (raiz: Node) => {
        if (raiz.nodeType === Node.TEXT_NODE) return trocarNo(raiz as Text);
        const andador = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
        while (andador.nextNode()) trocarNo(andador.currentNode as Text);
      };
      trocarEm(document.body);

      const janela = window as unknown as { __fixarTextoObserver?: MutationObserver };
      if (janela.__fixarTextoObserver) return;
      janela.__fixarTextoObserver = new MutationObserver((mudancas) => {
        for (const m of mudancas) {
          if (m.type === "characterData") trocarEm(m.target);
          m.addedNodes.forEach((no) => trocarEm(no));
        }
      });
      janela.__fixarTextoObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
    },
    [TEXTO_VARIAVEL.source, "gi"]
  );
}

/**
 * "networkidle" não basta: o Início ainda mostrava "Atualizando…" e os cards em esqueleto
 * quando a foto saía, e a referência pegava um ponto diferente do carregamento a cada
 * execução (CI de 09/11, ~12 mil pixels). Espera sumir todo sinal de carregamento. Se uma
 * tela nunca parar de carregar, a espera desiste e a foto sai como antes (a diferença
 * aparece na comparação, não num timeout).
 */
async function esperarCarregado(page: Page) {
  await page
    .waitForFunction(
      () =>
        !document.body.innerText.includes("Atualizando…") &&
        !document.querySelector('.esqueleto, .animate-pulse, [aria-busy="true"]'),
      null,
      { timeout: 15_000 }
    )
    .catch(() => undefined);
  await page.waitForLoadState("networkidle");
}

/** O Início cumprimenta pela hora e mostra a semana: o relógio fixo é o momento das referências. */
const RELOGIO_DO_INICIO = new Date("2026-12-31T11:00:00Z");

async function abrir(page: Page, rota: string, { esperarAvisos = false } = {}) {
  await page.goto(rota);
  await page.waitForLoadState("networkidle");
  await esperarCarregado(page);
  await page.evaluate(() => document.fonts.ready);
  // Só nas telas logadas: o cartão de análise de uso (canto inferior direito) chega depois do
  // carregamento, e sem esperar por ele a foto sai ora com ele, ora sem. Na tela de login não
  // existe cartão, e esperar à toa deixava a foto cair no meio da animação da página.
  if (esperarAvisos) {
    await page
      .getByText("Podemos medir como você usa a Pilar?")
      .waitFor({ timeout: 8000 })
      .catch(() => undefined);
  }
  await fixarTextoVariavel(page);
}

async function fixarMetas(page: Page) {
  const PESSOA = "00000000-0000-0000-0000-0000000fe001";
  const metas = [
    { id: "m1", nome: "Propostas enviadas no mês", alvo: 10, atual: 8, categoria: "comercial", prazo: "2099-12-31" },
    {
      id: "m2",
      nome: "Faturamento do mês",
      alvo: 250000,
      atual: 180000,
      unidade: "currency",
      indicador: "receita_recebida",
      recorrencia: "mensal",
    },
    {
      id: "m3",
      nome: "Revisar o padrão de pranchas",
      alvo: 100,
      atual: 60,
      unidade: "percentage",
      prazo: "2020-01-31",
    },
    { id: "m4", nome: "Projetos concluídos no ano", alvo: 24, atual: 24, indicador: "projetos_concluidos" },
    { id: "m5", nome: "Tarefas concluídas por mês", alvo: 12, atual: 5, categoria: "operacoes", pessoa_id: PESSOA },
  ].map((m) => ({
    unidade: "quantity",
    unidade_rotulo: null,
    indicador: null,
    recorrencia: "nenhuma",
    categoria: null,
    prazo: null,
    pessoa_id: null,
    descricao: null,
    periodo_inicio: null,
    created_at: "2026-12-01T12:00:00Z",
    ...m,
  }));
  await page.route("**/rest/v1/metas?*", (rota) => rota.fulfill({ json: metas }));
  await page.route("**/rest/v1/pessoas?*", (rota) => rota.fulfill({ json: [{ id: PESSOA, nome: "Rafael Mendes" }] }));
  await page.route("**/rest/v1/rpc/rpc_metas_progresso", (rota) =>
    rota.fulfill({
      json: metas.map((m) => ({
        meta_id: m.id,
        atual: m.atual,
        janela_inicio: m.recorrencia === "mensal" ? "2026-12-01" : null,
        janela_fim: m.recorrencia === "mensal" ? "2026-12-31" : null,
        restrito: false,
      })),
    })
  );
}

const opcoes = (page: Page) => ({
  mask: mascaras(page),
  animations: "disabled" as const,
  // Toasts fora da foto (aparecem e somem com tempo próprio).
  stylePath: path.resolve("e2e/visual/estabilizar.css"),
  caret: "hide" as const,
  // Limite absoluto, não proporcional: alargar a sidebar em 24px muda só ~1.200
  // pixels (cores parecidas), e 1% da tela (9.216) deixava passar. A referência é
  // gerada no mesmo runner, então o ruído entre execuções é ~0.
  maxDiffPixels: 100,
});

test.describe("Telas do app (desktop 1280×720)", () => {
  const telas = [
    ["inicio", "/inicio"],
    ["inicio-empresa", "/inicio?aba=empresa"],
    ["projetos-quadro", "/projetos"],
    ["fluxos", "/projetos/fluxos"],
    ["projeto-detalhe", "/projetos/00000000-0000-0000-0000-000000000401"],
    // Período "tudo": com o padrão "Este mês", o número de linhas mudaria com o dia.
    ["lancamentos", "/financeiro?tab=lancamentos&fp=tudo"],
    // Ampliação de 13/10: os módulos que tinham só teste de fluxo, sem foto da tela.
    ["obras", "/obras"],
    ["obra-detalhe", "/obras/00000000-0000-0000-0000-000000000a01"],
    ["obra-projeto", "/obras/00000000-0000-0000-0000-000000000a01?tab=projeto"],
    ["tarefas", "/gestao/tarefas"],
    ["leads", "/gestao/leads"],
    ["lead-detalhe", "/gestao/leads/00000000-0000-0000-0000-000000000201"],
    ["clientes-lista", "/gestao/clientes"],
    ["fornecedores", "/gestao/fornecedores"],
    ["cliente-detalhe", "/gestao/clientes/00000000-0000-0000-0000-000000000101"],
    ["propostas", "/gestao/propostas"],
    ["proposta-nova", "/gestao/propostas/nova"],
    ["estimativa-escopo", "/obras/estimativas/escopo/00000000-0000-0000-0000-000000000e01"],
  ] as const;

  test("estimativa-escopo-documento", async ({ page }) => {
    await abrir(page, "/obras/estimativas/escopo/00000000-0000-0000-0000-000000000e01", { esperarAvisos: true });
    // O seed pode trazer premissa pendente, que segura o documento.
    const confirmar = page.getByRole("button", { name: "Confirmar" });
    await expect(page.getByRole("button", { name: "Documento do cliente" })).toBeVisible();
    while (await confirmar.count()) await confirmar.first().click();
    await page.getByRole("button", { name: "Documento do cliente" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).toHaveScreenshot("estimativa-escopo-documento.png", opcoes(page));
  });

  test("financeiro-importar-lancamentos", async ({ page }) => {
    await abrir(page, "/financeiro?tab=lancamentos&fp=tudo", { esperarAvisos: true });
    await page.getByRole("button", { name: "Importar" }).first().click();
    const dialogo = page.getByRole("dialog").filter({ hasText: "Importar lançamentos" });
    await expect(dialogo.getByRole("radio", { name: "Extrato bancário" })).toBeVisible();
    await expect(dialogo).toHaveScreenshot("financeiro-importar-lancamentos.png", opcoes(page));
  });

  test("tarefa-nova", async ({ page }) => {
    await abrir(page, "/gestao/tarefas", { esperarAvisos: true });
    await page.getByRole("button", { name: "Nova tarefa" }).first().click();
    const dialogo = page.getByRole("dialog").filter({ hasText: "Prioridade" });
    await expect(dialogo.getByRole("radio", { name: "Média" })).toBeVisible();
    await expect(dialogo).toHaveScreenshot("tarefa-nova.png", opcoes(page));
  });

  test("transferencia-nova", async ({ page }) => {
    await abrir(page, "/gestao/financeiro?new=transferencia", { esperarAvisos: true });
    const dialogo = page.getByRole("dialog").filter({ hasText: "Novo lançamento" });
    await expect(dialogo.getByText("De onde para onde")).toBeVisible();
    await expect(dialogo).toHaveScreenshot("transferencia-nova.png", opcoes(page));
  });

  test("lancamento-novo", async ({ page }) => {
    await abrir(page, "/gestao/financeiro?new=despesa", { esperarAvisos: true });
    const dialogo = page.getByRole("dialog").filter({ hasText: "Novo lançamento" });
    await expect(dialogo.getByRole("radio", { name: "Despesa" })).toBeVisible();
    await expect(dialogo).toHaveScreenshot("lancamento-novo.png", opcoes(page));
  });

  // Grade da semana com tarefa com e sem horário. Relógio e tarefas fixos: a tela não depende do dia.
  test("agenda-semana", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
    const tarefa = (n: number, titulo: string, prazo: string, hora_inicio?: string, hora_fim?: string) => ({
      id: `00000000-0000-0000-0000-00000000ag0${n}`,
      numero: n,
      titulo,
      status: "a_fazer",
      prioridade: "media",
      prazo,
      hora_inicio: hora_inicio ?? null,
      hora_fim: hora_fim ?? null,
      labels: [],
      links: [],
      comentarios: [],
      responsaveis: [],
      projeto: null,
      obra: null,
    });
    const tarefas = [
      tarefa(1, "Revisar prancha estrutural", "2026-12-01", "09:00:00", "11:00:00"),
      tarefa(2, "Visita à obra", "2026-12-03", "14:00:00", "15:30:00"),
      tarefa(3, "Enviar memorial", "2026-12-02"),
    ];
    await page.route("**/rest/v1/tarefa_responsaveis?*", (rota) =>
      rota.fulfill({ json: tarefas.map((t) => ({ tarefa_id: t.id })) })
    );
    await page.route("**/rest/v1/tarefas?*", (rota) => rota.fulfill({ json: tarefas }));
    await page.route("**/rest/v1/rpc/get_minhas_disciplinas", (rota) => rota.fulfill({ json: [] }));
    await abrir(page, "/gestao/agenda", { esperarAvisos: true });
    await page.getByText("Semana", { exact: true }).click();
    await expect(page.getByText("Revisar prancha estrutural")).toBeVisible();
    await expect(page).toHaveScreenshot("agenda-semana.png", opcoes(page));
  });

  // Metas não têm seed: respostas fixas com cada estado do cartão (andamento, dinheiro, atrasada, batida, por pessoa).
  test("metas", async ({ page }) => {
    await fixarMetas(page);
    await abrir(page, "/gestao/metas", { esperarAvisos: true });
    await expect(page.getByRole("article", { name: "Faturamento do mês" })).toBeVisible();
    await expect(page).toHaveScreenshot("metas.png", opcoes(page));
  });

  // Painel com dados e relógio fixos: os gráficos dependem do mês corrente e o seed anda com o dia.
  test("financeiro-visao-geral", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1900 });
    await page.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
    const meses = ["Jul", "Ago", "Set", "Out", "Nov", "Dez"].map((m, i) => ({
      mes: `${m}/26`,
      receitas: 90000 + i * 8000,
      despesas: i === 2 ? 112000 : 70000 + i * 3000,
    }));
    const respostas: Record<string, unknown> = {
      get_finance_stats: {
        receitas_total: 660000,
        despesas_total: 501000,
        receitas_prev_total: 600000,
        despesas_prev_total: 480000,
        a_receber_total: 142600,
        a_receber_count: 9,
        a_pagar_total: 89300,
        a_pagar_count: 11,
      },
      get_finance_chart_mensal: meses,
      get_finance_chart_periodo: meses.map(({ mes, ...m }) => ({ bucket_label: mes, ...m })),
      get_finance_categorias: [36, 22, 17, 12, 8, 4, 1].map((pct, i) => ({
        categoria_nome: `Categoria ${i + 1}`,
        valor: pct * 1000,
        count: 7 - i,
      })),
      financeiro_visao: {
        vencido: { receber: 18400, pagar: 2100 },
        vencimentos: ["vencido", "ate_7", "ate_30", "ate_60", "depois"].map((faixa, i) => ({
          faixa,
          receber: 18000 + i * 4000,
          pagar: i * 9000,
        })),
        projetos: [
          { id: "p1", nome: "Edifício Aurora", receitas: 118000, despesas: 71000 },
          { id: "p2", nome: "Galpão Norte", receitas: 92000, despesas: 60000 },
          { id: "p3", nome: "Escola Horizonte", receitas: 41000, despesas: 47000 },
        ],
        projetos_total: 3,
        clientes: [
          { id: "c1", nome: "Construtora Aurora", valor: 187600 },
          { id: null, nome: "Sem cliente", valor: 60300 },
        ],
        contas: [
          { id: "a", nome: "Reserva", saldo: 42000 },
          { id: "b", nome: "Conta corrente", saldo: 18450 },
        ],
      },
    };
    for (const [rpc, json] of Object.entries(respostas))
      await page.route(`**/rest/v1/rpc/${rpc}`, (rota) => rota.fulfill({ json }));
    const titulo = {
      id: "t1",
      tipo: "receita",
      descricao: "Parcela 2 de 4",
      contraparte_nome: "Clínica Vida",
      projeto_nome: "Reforma da clínica",
      valor: 1000,
      data_vencimento: "2026-11-20",
    };
    await page.route("**/rest/v1/lancamentos?*", (rota) =>
      rota.fulfill({
        json: [titulo],
        headers: { "content-range": "0-0/1", "access-control-expose-headers": "content-range" },
      })
    );
    for (const tabela of ["projeto_marcos_cobranca", "extrato_movimentos", "pagamentos_informados"])
      await page.route(`**/rest/v1/${tabela}?*`, (rota) =>
        rota.fulfill({
          json: [],
          headers: { "content-range": "*/0", "access-control-expose-headers": "content-range" },
        })
      );
    await abrir(page, "/gestao/financeiro?tab=visao-geral&from=2026-07-01&to=2026-12-31", { esperarAvisos: true });
    await expect(page.getByText("Resultado por projeto")).toBeVisible();
    await expect(page.getByText("1 vencido", { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot("financeiro-visao-geral.png", opcoes(page));
  });

  for (const [nome, rota] of telas) {
    test(nome, async ({ page }) => {
      if (nome === "inicio") await page.clock.setFixedTime(RELOGIO_DO_INICIO);
      if (nome.startsWith("inicio")) {
        await fixarResumoSemanal(page);
        await fixarHistoricoDosAgentes(page);
      }
      if (nome === "tarefas") await fixarDiaDaSemana(page);
      await abrir(page, rota, { esperarAvisos: true });
      await expect(page.locator("#main-content")).toBeVisible();
      await expect(page).toHaveScreenshot(`${nome}.png`, opcoes(page));
    });
  }

  test("criar-senha-campo", async ({ page }) => {
    await abrir(page, "/campo/convite?token=exemplo&motivo=senha");
    await expect(page.getByRole("heading", { name: "Crie sua senha nova" })).toBeVisible();
    await expect(page).toHaveScreenshot("criar-senha-campo.png", opcoes(page));
  });

  test("criar-senha-portal", async ({ page }) => {
    await page.route("**/rest/v1/rpc/portal_convite_consultar", (rota) =>
      rota.fulfill({ json: { ok: true, nome: "Cliente Teste", email: "cliente@teste.com", empresa: "Escritório" } })
    );
    await abrir(page, "/cliente/convite?token=exemplo&motivo=senha");
    await expect(page.getByRole("heading", { name: "Crie sua senha nova" })).toBeVisible();
    await expect(page).toHaveScreenshot("criar-senha-portal.png", opcoes(page));
  });

  test("acesso-suspenso", async ({ page }) => {
    // Só a leitura do próprio perfil é trocada: o escritório do seed aparece suspenso pela Pilar.
    await page.route(
      (url) => url.pathname.endsWith("/rest/v1/profiles") && !!url.searchParams.get("select")?.startsWith("*,empresas"),
      async (route) => {
        const resposta = await route.fetch();
        const perfil = await resposta.json();
        perfil.role = "admin";
        perfil.empresas.status = "suspended";
        await route.fulfill({ response: resposta, json: perfil });
      }
    );
    await abrir(page, "/inicio");
    await expect(page.getByRole("heading", { name: "Acesso suspenso" })).toBeVisible();
    await expect(page).toHaveScreenshot("acesso-suspenso.png", opcoes(page));
  });
});

/**
 * O usuário do seed é ultra_admin e vem com os primeiros passos dispensados, então nem a
 * janela dos Termos nem a pílula aparecem. Só a leitura do próprio perfil é trocada.
 */
async function comoAdminNovo(page: Page) {
  await page.route(
    (url) => url.pathname.endsWith("/rest/v1/profiles") && !!url.searchParams.get("select")?.startsWith("*,empresas"),
    async (route) => {
      const resposta = await route.fetch();
      const perfil = await resposta.json();
      await route.fulfill({
        response: resposta,
        json: { ...perfil, role: "admin", onboarding_state: { ...perfil.onboarding_state, dismissed: false } },
      });
    }
  );
}

test.describe("Avisos por cima da tela", () => {
  // A janela dos Termos precisa cobrir tudo, inclusive sidebar e canto. O auth.setup já
  // aceita a versão atual, então a leitura do aceite é zerada só aqui.
  test("termos-janela", async ({ page }) => {
    await comoAdminNovo(page);
    await page.route(/rest\/v1\/terms_acceptances\?/, (route) => route.fulfill({ json: [] }));
    await abrir(page, "/gestao/tarefas", { esperarAvisos: true });
    await expect(page.getByRole("dialog", { name: "Novos Termos de Uso" })).toBeVisible();
    await expect(page).toHaveScreenshot("termos-janela.png", opcoes(page));
  });

  test("primeiros-passos-minimizado", async ({ page }) => {
    await comoAdminNovo(page);
    // Como admin a janela dos Termos abriria por cima: aqui o aceite já existe.
    await page.route(/rest\/v1\/terms_acceptances\?/, (route) =>
      route.fulfill({ json: [{ terms_version: TERMS_VERSION }] })
    );
    await abrir(page, "/gestao/tarefas", { esperarAvisos: true });
    const pilula = page.getByRole("button", { name: /^Primeiros passos/ });
    // Sem aviso no canto o painel abre inteiro; com aviso já nasce minimizado.
    const minimizar = page.getByRole("button", { name: "Minimizar" });
    await expect(pilula.or(minimizar)).toBeVisible();
    if (await minimizar.isVisible()) await minimizar.click();
    await expect(pilula).toHaveScreenshot("primeiros-passos-minimizado.png", opcoes(page));
  });
});

test.describe("Planta da obra", () => {
  // O seed não tem projeto lido: o arquivo pronto e o planta.json são fixados aqui.
  test("obra-projeto-planta", async ({ page }) => {
    await page.route(/rest\/v1\/obra_projeto_arquivo\?/, (route) =>
      route.fulfill({
        json: [
          {
            id: "00000000-0000-0000-0000-0000000000b1",
            obra_id: "00000000-0000-0000-0000-000000000a01",
            nome: "arquitetonico.dwg",
            disciplina: "arquitetura",
            formato: "dwg",
            tamanho_bytes: 1048576,
            status: "pronto",
            detalhe: null,
            created_at: "2026-01-05T12:00:00Z",
          },
        ],
      })
    );
    await page.route(/storage\/v1\/object\/obra-projeto\/.*planta\.json/, (route) =>
      route.fulfill({ path: path.resolve("e2e/visual/fixtures/planta-exemplo.json"), contentType: "application/json" })
    );
    await abrir(page, "/obras/00000000-0000-0000-0000-000000000a01?tab=projeto", { esperarAvisos: true });
    await expect(page.getByRole("img", { name: /planta/i })).toBeVisible();
    await expect(page).toHaveScreenshot("obra-projeto-planta.png", opcoes(page));
    await page.locator("path.cursor-pointer").first().click();
    await expect(page.getByRole("region", { name: "Detalhes da seleção" })).toBeVisible();
    await expect(page).toHaveScreenshot("obra-projeto-planta-selecao.png", opcoes(page));
  });
});

test.describe("Aviso de fluxo no projeto", () => {
  // O seed não liga projeto a fluxo: o vínculo e o fluxo são fixados aqui; as disciplinas são as do seed.
  test("projeto-aviso-fluxo", async ({ page }) => {
    await page.route(/rest\/v1\/projetos\?select=fluxo_id/, (route) =>
      route.fulfill({
        json: {
          fluxo_id: "00000000-0000-0000-0000-0000000000f1",
          fluxo_visto_em: null,
          status: "Em Andamento",
          data_inicio: "2026-01-05",
        },
      })
    );
    await page.route(/rest\/v1\/fluxos_disciplinas\?select=nome/, (route) =>
      route.fulfill({
        json: { nome: "Galpão logístico", etapas: [{ ordem: 1, nome: "CFTV + Dados" }], updated_at: "2026-01-05" },
      })
    );
    await abrir(page, "/projetos/00000000-0000-0000-0000-000000000401", { esperarAvisos: true });
    const aviso = page.getByRole("status").filter({ hasText: "está diferente deste projeto" });
    await expect(aviso).toHaveScreenshot("projeto-aviso-fluxo.png", opcoes(page));
  });
});

test.describe("Detalhe da disciplina (desktop 1280×720)", () => {
  // Prioridade em chips (R14): a foto é do painel que abre ao clicar na disciplina.
  test("disciplina-detalhe", async ({ page }) => {
    await abrir(page, "/projetos/00000000-0000-0000-0000-000000000401", { esperarAvisos: true });
    await page.getByRole("tab", { name: /Disciplinas/ }).click();
    await page.getByText("Estrutural", { exact: true }).locator("visible=true").first().click();
    const painel = page.getByRole("dialog");
    await expect(painel.getByRole("radiogroup", { name: "Prioridade" })).toBeVisible();
    await esperarCarregado(page);
    await fixarTextoVariavel(page);
    await expect(painel).toHaveScreenshot("disciplina-detalhe.png", opcoes(page));
  });
});

test.describe("Configurações (desktop 1280×720)", () => {
  // Painel Notificações: notificação do sistema neste aparelho e a grade por canal.
  // O CI não tem chave VAPID, então a chave fica travada com o aviso de ambiente.
  test("configuracoes-notificacoes", async ({ page }) => {
    await abrir(page, "/seguranca");
    await page
      .getByRole("navigation", { name: "Seções de configurações" })
      .getByRole("button", { name: "Notificações" })
      .click();
    await expect(page.getByText("Neste aparelho")).toBeVisible();
    await expect(page.getByRole("switch", { name: "Aparelho: Obras" })).toBeVisible();
    await expect(page).toHaveScreenshot("configuracoes-notificacoes.png", opcoes(page));
  });
});

// A previsão vem de fora e muda a cada hora: a foto usa quatro modelos fixos. Vale para o cartão
// de Clima, que cruza com a etapa, e para a pendência que a rotina do servidor abre.
test.describe("Chuva nas obras", () => {
  const dia = (n: number) => new Date(Date.UTC(2026, 0, 6 + n)).toISOString().slice(0, 10);
  const dias = Array.from({ length: 7 }, (_, n) => dia(n));
  const obra = "00000000-0000-0000-0000-000000000a01";

  async function fixarPrevisao(page: Page) {
    await page.clock.setFixedTime(new Date("2026-01-06T12:00:00Z"));
    await page.route("https://api.open-meteo.com/**", (route) => {
      const deModelos = route.request().url().includes("models=");
      const iguais = (valor: number) => dias.map(() => valor);
      return route.fulfill({
        json: deModelos
          ? {
              daily: {
                time: dias,
                precipitation_sum_ecmwf_ifs025: [0, 6, 20, 12, 0, 0, 0],
                precipitation_sum_gfs_seamless: [0, 0, 18, 9, 0, 0, 0],
                precipitation_sum_icon_seamless: [0, 0, 16, 0, 0, 0, 0],
                precipitation_sum_gem_seamless: [0, 0, 1, 0, 0, 0, 0],
              },
            }
          : {
              current: { temperature_2m: 27, weather_code: 2, wind_speed_10m: 12, relative_humidity_2m: 60, is_day: 1 },
              daily: {
                time: dias,
                weather_code: iguais(2),
                temperature_2m_max: iguais(30),
                temperature_2m_min: iguais(19),
                precipitation_probability_max: iguais(40),
                precipitation_sum: iguais(0),
                wind_speed_10m_max: iguais(15),
                uv_index_max: iguais(8),
                sunrise: dias.map((d) => `${d}T05:40`),
                sunset: dias.map((d) => `${d}T18:50`),
              },
            },
      });
    });
  }

  test("obras-clima-chuva", async ({ page }) => {
    await fixarPrevisao(page);
    await page.route(/\/rest\/v1\/obras\?/, async (route) => {
      const resposta = await route.fetch();
      const corpo = await resposta.json();
      if (!Array.isArray(corpo)) return route.fulfill({ response: resposta });
      const json = corpo
        .filter((o: { id: string }) => o.id === obra)
        .map((o: object) => ({ ...o, latitude: -22.2, longitude: -49.9 }));
      return route.fulfill({ response: resposta, json });
    });
    await page.route(/\/rest\/v1\/tarefas\?.*sensivel_clima=not\.is\.null/, (route) =>
      route.fulfill({
        json: [
          {
            id: "00000000-0000-0000-0000-0000000000f1",
            titulo: "Concretar laje do 2º pavimento",
            sensivel_clima: "concretagem",
            data_inicio: dia(1),
            prazo: dia(4),
            status: "pendente",
            obra_id: obra,
          },
        ],
      })
    );
    await abrir(page, "/obras/clima", { esperarAvisos: true });
    await expect(page.getByText(/3 de 4 previsões indicam chuva/)).toBeVisible();
    await expect(page).toHaveScreenshot("obras-clima-chuva.png", opcoes(page));
  });

  test("agentes-pendencia-de-chuva", async ({ page }) => {
    await page.route(/\/rest\/v1\/agente_pendencias\?/, (route) =>
      route.request().method() !== "GET"
        ? route.fallback()
        : route.fulfill({
            json: [
              {
                id: "00000000-0000-0000-0000-0000000000f2",
                tipo: "clima_chuva_provavel",
                area: "obra",
                severidade: "high",
                titulo: "Chuva provável: Concretar laje do 2º pavimento",
                detalhe: "Quinta, 08/01 · Casa Exemplo. Decida se mantém a etapa ou muda a data.",
                dados: { modelos_chuva: 3, modelos_total: 4, chuva_mm: 18 },
                link: `/obras/${obra}?tab=cronograma`,
                acao_sugerida: null,
                status: "aberta",
                primeira_deteccao: new Date().toISOString(),
              },
            ],
          })
    );
    await abrir(page, "/agentes?aba=pendencias", { esperarAvisos: true });
    // Só a área da obra: o aditivo do seed empurra o cartão para fora da foto e mostra a hora do dia.
    await page.getByRole("button", { name: /^Obra\s*1$/ }).click();
    await expect(page.getByText("3 de 4 previsões indicam chuva")).toBeVisible();
    await expect(page).toHaveScreenshot("agentes-pendencia-de-chuva.png", opcoes(page));
  });
});

// Conversas com os agentes: o seed não tem, e a resposta de verdade é texto de IA, que muda a cada vez.
test.describe("agentes", () => {
  const DIA = 86_400_000;
  const conversa = (n: number, titulo: string, dias: number, fixada = false) => {
    const quando = new Date(Date.now() - dias * DIA).toISOString();
    return {
      id: `00000000-0000-0000-0000-0000000000c${n}`,
      titulo,
      fixada_em: fixada ? quando : null,
      ultima_mensagem_em: quando,
    };
  };
  const mensagem = (n: number, role: string, content: string, meta: object | null = null) => ({
    id: `00000000-0000-0000-0000-0000000000e${n}`,
    role,
    content,
    meta,
  });

  test.beforeEach(async ({ page }) => {
    await page.route(/\/rest\/v1\/chat_sessions\?/, (route) =>
      route.fulfill({
        json: [
          conversa(1, "Recebimentos atrasados e de quem", 0),
          conversa(2, "Resumo para a reunião de sócios", 3, true),
          conversa(3, "Prazo da Residência Lima", 5),
        ],
      })
    );
    // A tela lê da mais nova para a mais antiga.
    await page.route(/\/rest\/v1\/chat_messages\?/, (route) =>
      route.fulfill({
        json: [
          mensagem(2, "assistant", "Dois recebimentos estão atrasados:\n\n- **Clínica Vida**\n- **Residência Lima**", {
            agente: "financeiro",
            agente_label: "Agente Financeiro",
            fontes: ["recebimentos"],
          }),
          mensagem(1, "user", "Quais recebimentos estão atrasados e de quem?"),
        ],
      })
    );
    await page.route(/\/rest\/v1\/agente_pendencias\?/, (route) => route.fulfill({ json: [] }));
  });

  const abrirPainel = async (page: Page) => {
    const botao = page.getByRole("button", { name: /^Abrir conversas/ });
    if (await botao.isVisible()) await botao.click();
  };

  test("agentes-inicio", async ({ page }) => {
    await abrir(page, "/agentes");
    // O título não serve de espera: a máscara de datas troca o "hoje" dele.
    await expect(page.getByRole("group", { name: "Time de agentes" })).toBeVisible();
    await expect(page).toHaveScreenshot("agentes-inicio.png", opcoes(page));
  });

  test("agentes-conversa", async ({ page }) => {
    await abrir(page, "/agentes");
    await abrirPainel(page);
    await page.getByRole("button", { name: "Recebimentos atrasados e de quem", exact: true }).click();
    await expect(page.getByText("Clínica Vida")).toBeVisible();
    await expect(page).toHaveScreenshot("agentes-conversa.png", opcoes(page));
  });

  // Planilha lida no navegador: sem IA, então o texto é sempre o mesmo.
  test("agentes-arquivo", async ({ page }) => {
    await page.route(/\/rest\/v1\/fornecedores\?/, (route) => route.fulfill({ json: [] }));
    await page.route(/\/rest\/v1\/(chat_sessions|chat_messages)(\?|$)/, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 201, json: { id: "00000000-0000-0000-0000-0000000000f1" } })
        : route.fallback()
    );
    await abrir(page, "/agentes");
    await page.getByLabel("Arquivo para os agentes").setInputFiles({
      name: "fornecedores.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Nome;Telefone\nPapelaria Central;1\nGráfica Modelo;2\nPapelaria Central;1"),
    });
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.getByRole("button", { name: "Conferir e importar 2" })).toBeVisible();
    await expect(page).toHaveScreenshot("agentes-arquivo.png", opcoes(page));
  });

  // Pergunta mandada com o arquivo: o conteúdo lido no navegador tem que chegar ao agente.
  test("agentes-pergunta-do-arquivo", async ({ page }) => {
    await page.route("**/functions/v1/ai-chat", (route) => {
      const { arquivos, anexo } = route.request().postDataJSON();
      expect(anexo.nome).toBe("despesas.csv");
      expect(arquivos[0]).toMatchObject({ colunas: ["Descrição", "Valor"], total_linhas: 2 });
      const final = {
        sessionId: "00000000-0000-0000-0000-0000000000c9",
        tipo: "resposta",
        resposta: "As duas despesas da planilha somam **R$ 609,00**.",
        agentes: [{ agente: "financeiro", agente_label: "Agente Financeiro", fontes: ["despesas.csv"] }],
      };
      return route.fulfill({
        contentType: "text/event-stream",
        body: `event: final\ndata: ${JSON.stringify(final)}\n\n`,
      });
    });
    await abrir(page, "/agentes");
    await page.getByLabel("Arquivo para os agentes").setInputFiles({
      name: "despesas.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Descrição;Valor\nLicença;389,00\nCombustível;220,00"),
    });
    await page.getByLabel("Mensagem para os agentes").fill("Quanto dá a soma?");
    await page.getByRole("button", { name: "Enviar" }).click();
    // O valor não serve de espera: a máscara troca dinheiro por zeros.
    await expect(page.getByText("As duas despesas da planilha somam")).toBeVisible();
    await expect(page).toHaveScreenshot("agentes-pergunta-do-arquivo.png", opcoes(page));
  });
});

// Pedido que um app de IA preparou: o seed não tem, e a fila precisa dele para o card aparecer.
test("agentes-pedido-de-app", async ({ page }) => {
  const projeto = "00000000-0000-0000-0000-000000000401";
  const item = (n: number, titulo: string) => ({
    tarefa_id: `00000000-0000-0000-0000-0000000000d${n}`,
    projeto_id: projeto,
    titulo,
    status_anterior: "fazendo",
  });
  await page.route(/\/rest\/v1\/agent_runs\?/, (route) =>
    decodeURIComponent(route.request().url()).includes("agent_type=eq.mcp_tarefa_status")
      ? route.fulfill({
          json: [
            {
              id: "00000000-0000-0000-0000-0000000000d0",
              result: {
                status_destino: "concluida",
                itens: [item(1, "Revisar planta de formas"), item(2, "Enviar memorial de cálculo")],
              },
            },
          ],
        })
      : route.fallback()
  );
  await abrir(page, "/agentes?aba=pendencias", { esperarAvisos: true });
  await page.getByRole("button", { name: "Ver as 2" }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await expect(page).toHaveScreenshot("agentes-pedido-de-app.png", opcoes(page));
});

// Duas conexões do mesmo app aparecem como uma linha só.
test("configuracoes-apps-de-ia", async ({ page }) => {
  await page.route(/\/auth\/v1\/[^?]*grants(\?|$)/, (route) =>
    route.fulfill({
      json: [
        { client: { id: "00000000-0000-0000-0000-0000000000a1", name: "Claude" }, granted_at: "2026-01-02T10:00:00Z" },
        { client: { id: "00000000-0000-0000-0000-0000000000a2", name: "Claude" }, granted_at: "2026-01-05T10:00:00Z" },
      ],
    })
  );
  await page.route(/\/rest\/v1\/rpc\/mcp_(financeiro|projetos|tarefas)_permissao/, (route) =>
    route.fulfill({ json: true })
  );
  await abrir(page, "/seguranca");
  await page
    .getByRole("navigation", { name: "Seções de configurações" })
    .getByRole("button", { name: "Integrações" })
    .click();
  await expect(page.getByRole("button", { name: "Opções de Claude" })).toBeVisible();
  await expect(page).toHaveScreenshot("configuracoes-integracoes.png", opcoes(page));
  await page.getByRole("button", { name: /^Claude/ }).click();
  await expect(page.getByRole("radiogroup", { name: "Acesso: Projetos" })).toBeVisible();
  await expect(page).toHaveScreenshot("configuracoes-apps-de-ia.png", opcoes(page));
});

// Os chamados do seed não existem: a lista e a conversa são fixadas aqui. Como o conteúdo
// é fixo, a tabela aparece na foto (as datas viram "0000" em fixarTextoVariavel).
const CHAMADO_ABERTO = "00000000-0000-0000-0000-0000000000c1";

function chamado(id: string, protocolo: string, categoria: string, titulo: string, status: string) {
  return {
    id,
    protocolo,
    categoria,
    tipo: categoria === "bug" ? "bug" : "sugestao",
    titulo,
    descricao: "Ao exportar o relatório do mês, o arquivo sai sem a coluna de saldo.",
    status_atendimento: status,
    print_path: null,
    created_at: "2026-01-05T12:00:00Z",
    ultima_interacao_em: "2026-01-06T12:00:00Z",
    resolvido_em: null,
  };
}

async function fixarChamados(page: Page) {
  await page.route(/rest\/v1\/feature_suggestions\?/, (route) =>
    route.fulfill({
      json: [
        chamado(CHAMADO_ABERTO, "CH-2026-000003", "bug", "Relatório sem a coluna de saldo", "aguardando_cliente"),
        chamado("00000000-0000-0000-0000-0000000000c2", "CH-2026-000002", "duvida", "Como convidar o cliente", "novo"),
        chamado(
          "00000000-0000-0000-0000-0000000000c3",
          "CH-2026-000001",
          "sugestao",
          "Filtro por disciplina",
          "resolvido"
        ),
      ],
    })
  );
  await page.route(/rest\/v1\/feature_suggestion_eventos\?/, (route) =>
    route.fulfill({
      json: [
        {
          id: "00000000-0000-0000-0000-0000000000e1",
          tipo: "status",
          de: "aguardando_cliente",
          para: "resolvido",
          reabertura: false,
          tipo_autor: "pilar",
          created_at: "2026-01-05T15:01:00Z",
        },
        {
          id: "00000000-0000-0000-0000-0000000000e2",
          tipo: "status",
          de: "resolvido",
          para: "aguardando_pilar",
          reabertura: true,
          tipo_autor: "cliente",
          created_at: "2026-01-06T12:00:01Z",
        },
      ],
    })
  );
  await page.route(/rest\/v1\/feature_suggestion_mensagens\?/, (route) =>
    route.fulfill({
      json: [
        {
          id: "00000000-0000-0000-0000-0000000000d1",
          autor_id: null,
          tipo_autor: "pilar",
          conteudo: "Conseguimos reproduzir. Qual mês você estava exportando?",
          visibilidade: "publica",
          anexos: [],
          created_at: "2026-01-05T15:00:00Z",
        },
        {
          id: "00000000-0000-0000-0000-0000000000d2",
          autor_id: null,
          tipo_autor: "cliente",
          conteudo: "O de dezembro.",
          visibilidade: "publica",
          anexos: [],
          created_at: "2026-01-06T12:00:00Z",
        },
      ],
    })
  );
}

test.describe("Meus chamados (desktop 1280×720)", () => {
  test("meus-chamados", async ({ page }) => {
    await fixarChamados(page);
    await abrir(page, "/meus-chamados", { esperarAvisos: true });
    await expect(page.getByText("Relatório sem a coluna de saldo")).toBeVisible();
    await expect(page).toHaveScreenshot("meus-chamados.png", { ...opcoes(page), mask: [] });
  });

  test("meus-chamados-conversa", async ({ page }) => {
    await fixarChamados(page);
    await abrir(page, `/meus-chamados?chamado=${CHAMADO_ABERTO}`, { esperarAvisos: true });
    const conversa = page.getByRole("dialog");
    await expect(conversa.getByText("O de dezembro.")).toBeVisible();
    await expect(conversa).toHaveScreenshot("meus-chamados-conversa.png", opcoes(page));
  });
});

test.describe("Celular (390×844)", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("inicio-celular", async ({ page }) => {
    await fixarResumoSemanal(page);
    await fixarHistoricoDosAgentes(page);
    await page.clock.setFixedTime(RELOGIO_DO_INICIO);
    await abrir(page, "/inicio", { esperarAvisos: true });
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page).toHaveScreenshot("inicio-celular.png", opcoes(page));
  });

  test("meus-chamados-celular", async ({ page }) => {
    await fixarChamados(page);
    await abrir(page, "/meus-chamados", { esperarAvisos: true });
    await expect(page.getByText("Relatório sem a coluna de saldo")).toBeVisible();
    await expect(page).toHaveScreenshot("meus-chamados-celular.png", { ...opcoes(page), mask: [] });
  });

  test("obras-celular", async ({ page }) => {
    await abrir(page, "/obras", { esperarAvisos: true });
    await expect(page.getByRole("region", { name: "Quadro de obras" })).toBeVisible();
    await expect(page).toHaveScreenshot("obras-celular.png", opcoes(page));
  });
});

test.describe("Tablet em pé (768×1024)", () => {
  test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true });

  const telas = [
    ["fornecedores-tablet", "/gestao/fornecedores"],
    ["projeto-detalhe-tablet", "/projetos/00000000-0000-0000-0000-000000000401"],
  ] as const;

  for (const [nome, rota] of telas) {
    test(nome, async ({ page }) => {
      await abrir(page, rota, { esperarAvisos: true });
      await expect(page.locator("#main-content")).toBeVisible();
      await expect(page).toHaveScreenshot(`${nome}.png`, opcoes(page));
    });
  }
});

test.describe("Login (sem sessão)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("login", async ({ page }) => {
    await abrir(page, "/login");
    await expect(page.locator('input[type="email"]')).toBeVisible();
    // O widget do captcha (iframe de terceiro) muda sozinho: fora da comparação.
    await expect(page).toHaveScreenshot("login.png", {
      ...opcoes(page),
      mask: [...mascaras(page), page.locator("iframe")],
    });
  });

  test("checkout", async ({ page }) => {
    // Planos fixos: a tela não muda quando o preço do banco mudar.
    await page.route("**/rest/v1/pilar_subscription_plans*", (rota) =>
      rota.fulfill({
        json: [
          ["starter", "Essencial", 290, 15],
          ["pro", "Profissional", 490, 40],
          ["enterprise", "Escala", 990, null],
        ].map(([slug, nome, preco, projetos], i) => ({
          id: slug,
          slug,
          nome,
          descricao: null,
          preco_mensal: preco,
          preco_anual: Number(preco) * 10,
          max_usuarios: null,
          max_projetos: projetos,
          max_obras: 5,
          max_leads: 200,
          tokens_mensais: 2_000_000,
          features: [],
          destaque: false,
          ordem: i,
        })),
      })
    );
    await abrir(page, "/checkout?plano=pro");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page).toHaveScreenshot("checkout.png", opcoes(page));
  });

  test("recuperar-senha", async ({ page }) => {
    await abrir(page, "/forgot-password");
    await expect(page.getByRole("heading", { name: "Recuperar a senha" })).toBeVisible();
    await expect(page).toHaveScreenshot("recuperar-senha.png", opcoes(page));
  });

  for (const [nome, rota] of [
    ["recuperar-senha-campo", "/campo/esqueci-senha"],
    ["recuperar-senha-portal", "/cliente/esqueci-senha"],
  ]) {
    test(nome, async ({ page }) => {
      await abrir(page, rota);
      await expect(page.getByRole("heading", { name: "Recuperar a senha" })).toBeVisible();
      await expect(page).toHaveScreenshot(`${nome}.png`, opcoes(page));
    });
  }
});

test.describe("Portal do cliente", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("portal-dashboard", async ({ page }) => {
    test.skip(!process.env.E2E_PORTAL_EMAIL, "Sem usuário de portal (E2E_PORTAL_EMAIL)");
    await page.goto("/cliente/login");
    await page.fill('input[type="email"]', process.env.E2E_PORTAL_EMAIL!);
    await page.fill('input[type="password"]', process.env.E2E_PORTAL_PASSWORD!);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/cliente\/dashboard/, { timeout: 15_000 });
    // Sem novo goto: a sessão do portal vive na página, recarregar volta pro login.
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    // Entra por login, não por abrir(): sem isto "Início: 03/11/2026" fica com a largura
    // dos dígitos do dia e a máscara muda de caixa de um dia para o outro (CI de 03/11, 107 px).
    await fixarTextoVariavel(page);
    await expect(page.getByRole("heading", { level: 1, name: /Olá/i })).toBeVisible();
    await expect(page).toHaveScreenshot("portal-dashboard.png", opcoes(page));
  });
});

// O seed do CI não tem aditivo enviado nem resposta: a leitura é fixada aqui.
test.describe("Aditivo com aceite do cliente", () => {
  test("projeto-aditivos", async ({ page }) => {
    await page.route(/rest\/v1\/escopos_safe\?/, (route) =>
      route.request().url().includes("tipo=eq.escopo") ? route.continue() : route.fulfill({ json: aditivos })
    );
    await abrir(page, "/projetos/00000000-0000-0000-0000-000000000401#escopo", { esperarAvisos: true });
    const cartoes = page.getByTestId("aditivo-card");
    await expect(cartoes).toHaveCount(2);
    await expect(cartoes.nth(0)).toHaveScreenshot("aditivo-aguardando.png", opcoes(page));
    await expect(cartoes.nth(1)).toHaveScreenshot("aditivo-aceito.png", opcoes(page));
  });
});

test.describe("Aditivo no portal", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("portal-aditivos", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pilar_portal_token", "exemplo"));
    await page.route(/rest\/v1\/rpc\//, (route) => {
      const rpc = new URL(route.request().url()).pathname.split("/").pop() as keyof typeof portalRpcs;
      return route.fulfill({ json: portalRpcs[rpc] ?? null });
    });
    await abrir(page, "/cliente/projeto/00000000-0000-0000-0000-000000000401");
    await expect(page.getByText("Aditivo para você responder")).toBeVisible();
    await expect(page).toHaveScreenshot("portal-aditivos.png", opcoes(page));
  });
});

test.describe("Editor de fluxo", () => {
  // Fluxo comprido e fixo: é o que corta a primeira etapa e estoura a etiqueta quando o desenho quebra.
  const etapas = [
    [1, "Briefing e levantamento", 8],
    [2, "Estudo preliminar", 16],
    [3, "Anteprojeto", 16],
    [4, "Projeto legal (prefeitura)", 21],
    [4, "Interiores", 32],
    [5, "Projeto executivo", 36],
    [6, "Acompanhamento de obra", 28],
  ].map(([ordem, nome, duracao_dias_uteis]) => ({ ordem, nome, duracao_dias_uteis }));

  test("fluxo-editor", async ({ page }) => {
    const id = "00000000-0000-0000-0000-0000000000f2";
    await page.route(/rest\/v1\/fluxos_disciplinas\?select=/, (route) =>
      route.fulfill({ json: [{ id, nome: "Residencial", descricao: null, ativo: true, etapas }] })
    );
    await abrir(page, `/projetos/fluxos/${id}`, { esperarAvisos: true });
    await expect(page.getByRole("button", { name: "Salvar alterações" })).toBeVisible();
    await expect(page).toHaveScreenshot("fluxo-editor.png", opcoes(page));
  });
});

// Telas de entrada de quem já tem sessão: casco único (AuthShell). Tudo que viria do banco é fixado aqui.
const semBanco = {
  "conectar-app": async (page: Page) => {
    await page.route("**/auth/v1/oauth/authorizations/*", (rota) =>
      rota.fulfill({
        json: {
          authorization_id: "auth_1234abcd",
          redirect_uri: "https://claude.ai/api/mcp/auth_callback",
          client: { id: "c1", name: "Claude", uri: "", logo_uri: "" },
          user: { id: "u1", email: "dev@local.test" },
          scope: "openid",
        },
      })
    );
    await abrir(page, "/oauth/autorizar?authorization_id=auth_1234abcd");
    await expect(page.getByRole("heading", { name: "Conectar Claude à Pilar" })).toBeVisible();
  },
  "verificacao-instalar": async (page: Page) => {
    // O cadastro do fator é simulado: a conta do CI não pode ganhar um fator de verdade.
    await page.route("**/auth/v1/factors*", (rota) =>
      rota.fulfill({
        json: { id: "f1", type: "totp", totp: { qr_code: "<svg/>", secret: "CHAVEDEEXEMPLO", uri: "otpauth://x" } },
      })
    );
    await abrir(page, "/mfa/setup");
    await expect(page.getByRole("heading", { name: "Instale o app autenticador" })).toBeVisible();
  },
  "confirme-escritorio": async (page: Page) => {
    await page.route("**/rest/v1/profiles?select=*%2Cempresas*", async (rota) => {
      const resposta = await rota.fetch();
      const perfil = await resposta.json();
      await rota.fulfill({
        response: resposta,
        json: {
          ...perfil,
          role: "admin",
          onboarding_completed: true,
          empresas: {
            ...perfil.empresas,
            nome: "Escritório Exemplo",
            cnpj: null,
            site: null,
            email: null,
            logo_url: null,
            status: "active",
            onboarding_completed: false,
          },
        },
      });
    });
    await page.route("**/rest/v1/onboarding_respostas*", (rota) => rota.fulfill({ json: [] }));
    await abrir(page, "/company-setup");
    await expect(page.getByRole("heading", { name: "Confirme seu escritório" })).toBeVisible();
  },
  "sem-escritorio": async (page: Page) => {
    await page.route("**/rest/v1/profiles?select=*%2Cempresas*", (rota) =>
      rota.fulfill({ status: 406, json: { code: "PGRST116", message: "no rows", details: null, hint: null } })
    );
    await page.route("**/rest/v1/rpc/aceitar_convite_pendente", (rota) => rota.fulfill({ json: null }));
    await abrir(page, "/inicio");
    await expect(page.getByRole("heading", { name: "Sua conta está sem escritório" })).toBeVisible();
  },
  "nao-encontrada": async (page: Page) => {
    await abrir(page, "/projetos-antigos/exemplo");
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  },
} satisfies Record<string, (page: Page) => Promise<void>>;

for (const [sufixo, uso] of [
  ["", {}],
  ["-celular", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
] as const) {
  test.describe(`Telas de entrada com sessão${sufixo}`, () => {
    test.use(uso);
    for (const [nome, preparar] of Object.entries(semBanco)) {
      test(`${nome}${sufixo}`, async ({ page }) => {
        await preparar(page);
        await expect(page).toHaveScreenshot(`${nome}${sufixo}.png`, { ...opcoes(page), fullPage: true });
      });
    }
  });
}
