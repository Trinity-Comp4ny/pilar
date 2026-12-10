# Base de conhecimento Programming (98 posts)

Destilado dos 98 posts salvos na coleção Programming (@_matrezende). Regras de
UI que viraram regra numerada estão em [`regras-design.md`](regras-design.md).

## Aviso sobre a fonte

- A maioria dos posts é isca de comentário ("comenta X que te mando na DM"). O
  material prometido quase nunca está na fonte.
- Nada aqui inventa o conteúdo de vídeo não detalhado. Quando falta detalhe,
  está dito.
- Este arquivo foi montado em 10/12/2026 a partir de um resumo da coleção. **A
  base original item a item não está no repo**, então a maioria dos posts
  aparece sem link individual. Só há link onde ele foi fornecido.

Marcação usada:

- **[autor]** afirmação ou número do autor do post, não verificado.
- **[repo]** fato conferido no código da Pilar (commit `4d10375a`).

---

## A. UI/UX (24 posts)

Posts: nº 1, 3, 4, 5, 8, 9, 14, 16, 17, 21, 25, 26, 30, 31, 32, 33, 36, 59, 77,
83, 92, 95, 96, 97.

### Regras que não se sobrepõem a R1–R30

#### nº 95 — Um só botão primário por tela, com revelação progressiva

- Uma tela tem um botão primário. Ações secundárias vão para "Mais" (bottom
  sheet).
- Em transações, trocar identificador genérico por um real (ex.: logo do banco
  em vez de seta genérica).
- Fonte: <https://www.instagram.com/p/DgsJW_qti_g/> (o post citado pelo
  Matheus).
- Status: entrou no `SKILL.md` §12 e no checklist §10, item 9 (PR #1208). A
  aplicação por tela está pendente: auditar obra e financeiro primeiro.

#### nº 96 — Checklist da sidebar

- Até 5 itens primários; busca no topo com atalho; secundários no rodapé;
  recolhida só com ícones.
- Fonte: sem link nesta passada.
- Status: parcial. Trilho recolhido só com ícones: sim. A busca com atalho `/`
  existe, mas no `PageHeader`, não no topo da sidebar. Limite de 5 primários e
  secundários no rodapé: não verificados.

#### nº 3 — Abertura como peça de marca

- A tela de abertura é parte da marca.
- Status: no produto, o login tem logo animada e `VideoLateral`. Não há splash
  screen (o app é web).

#### nº 16 — Complexidade invisível

- **Regra:** fluxo curto, poucos toques; a complexidade fica no sistema, não na
  pessoa.
- Status: já é o desenho do Campo e do RDO. Fica registrada aqui com esse nome.

#### nº 33 — Paletas monocromáticas

- Trabalhar com escala tonal de neutros.
- Status: a escala de neutros existe em `tokens.css`; não há paleta
  monocromática nomeada.

#### nº 92 — Redesign de dashboard SaaS, antes e depois por componente

- Referência para tabelas e dashboards, onde as regras R1–R38 não têm item
  específico.

#### nº 97 — Nomeação Base, Propósito, Tamanho, Estado

- Já coberta pela [R27](regras-design.md#r27--nome-base-propósito-tamanho-estado).

#### nº 9 — Lei de Jakob

- A pessoa espera que o produto funcione como os que ela já usa. Usada para
  limitar a ação central na tab bar
  ([R13](regras-design.md#r13--tab-bar-só-navega)).

### Não se aplica à Pilar

| nº     | Tema                                         | Motivo                                                                  |
| ------ | -------------------------------------------- | ----------------------------------------------------------------------- |
| 5      | Triângulo invisível em mega-menus            | Não há mega-menu no produto                                             |
| 31     | Paletas imobiliárias (AIONE, ALTUM, VERTICE) | Inspiração para artes, não regra de produto                             |
| 17, 25 | Fonte display como logo                      | Inspiração para capas; o produto usa Geist e Inter por decisão de marca |
| 8, 30  | Disciplina de 2 a 3 cores                    | Já é o princípio da marca: Paper, Ink e verde como tempero              |

### Sem detalhe nesta passada

nº 1, 4, 14, 21, 26, 32, 36, 59, 77 e 83.

### Lançamento (nº 44, 45 e 47)

Checklist de lançamento citado nos três posts.

| Item                          | Status                                                                                                                                                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Favicon                       | [repo] presente (`public/` e `apps/marketing/public/`)                                                                                                                                                                                               |
| Imagem de Open Graph          | [repo] presente no site (`og-image-v3.jpg`)                                                                                                                                                                                                          |
| Página 404                    | [repo] presente no site (`404.html`)                                                                                                                                                                                                                 |
| `robots.txt` e sitemap        | [repo] presentes no site                                                                                                                                                                                                                             |
| Analytics e GTM               | [repo] o app tem GTM (`src/lib/gtm.ts`) e PostHog (`src/lib/analytics.ts`), carregados só com consentimento (ADR 0022); publicidade sempre negada. O site tem `apps/marketing/src/analytics.ts`. Se os eventos chegam em produção não foi verificado |
| Pixels de anúncio             | Pendente de confirmação: não conferido o que o contêiner GTM dispara                                                                                                                                                                                 |
| Chamada para ação na 1ª dobra | Pendente: não dá para conferir por leitura de código                                                                                                                                                                                                 |

---

## B. Ferramentas e stack com Claude Code (43 posts)

A ideia repetida em mais de 25 posts **[autor]**: skills e contexto valem mais
que trocar de modelo; `CLAUDE.md` e `SKILL.md` antes de gerar.

O resumo da coleção traz só os nomes. As colunas "Para que serve" e "Vale
testar" são triagem a partir do nome e do que o repo já tem: não vêm dos posts
e nenhuma ferramenta foi testada.

| Skill ou ferramenta            | Para que serve                                | Vale testar na Pilar                             |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------ |
| frontend-design                | Orientar a IA ao gerar interface              | Sim, desde que o DS prevaleça                    |
| brainstorming                  | Explorar opções antes de implementar          | Sim, em feature nova                             |
| adversarial-review             | Revisão que procura falhas de propósito       | Sim, em mudança de risco                         |
| superpowers                    | Pacote de skills de processo                  | Avaliar, para não duplicar as regras do repo     |
| claude-mem                     | Memória entre sessões                         | Não por ora: a memória por arquivos já cobre     |
| ui-ux-pro-max                  | Orientação de UI e UX                         | Avaliar; pode conflitar com o DS                 |
| Taste Skill                    | Orientação de estilo                          | Avaliar; pode conflitar com a marca              |
| Refero Styles                  | Referências de estilo                         | Só como inspiração                               |
| Design MD (extensão do Chrome) | Gerar descrição de design a partir de um site | Só como inspiração                               |
| Plugin Supabase                | Trabalhar com o banco e as funções            | Sim, respeitando o ADR 0007 (ambiente explícito) |
| Plugin Vercel                  | Trabalhar com deploy                          | Avaliar                                          |
| Chrome DevTools MCP            | Depurar no navegador                          | Sim, para desempenho e erros                     |
| Agent Browser                  | Navegação automatizada                        | Avaliar; já há Playwright em `e2e/`              |

**Anúncios:** nº 10, nº 69 e outros sem conteúdo técnico têm só a legenda. O
conteúdo do vídeo não é conhecido.

---

## C. Arquitetura e código (12 posts)

### Segurança (6 posts)

Temas: limite de requisições, cabeçalhos de segurança, chaves expostas, JWT sem
checagem de autorização e ferramentas internas expostas.

O nº 57 alerta que um ataque sem limite de requisições pode gerar uma conta de
US$ 950 mil **[autor]**.

Checklist para uma auditoria da Pilar (multiempresa e em prospecção). **É uma
lista do que conferir; não afirma que a auditoria foi feita.** Achado de
auditoria não entra neste repo, que é público.

- [ ] Toda edge function tem limite de requisições por empresa.
- [ ] Cabeçalhos de segurança configurados no app e no site.
- [ ] Nenhuma chave secreta no bundle do cliente nem no histórico do Git.
- [ ] Validar o JWT não basta: cada operação confere a autorização, com RLS por
      empresa.
- [ ] Ferramentas internas e administrativas inacessíveis sem permissão.

### Escalabilidade e lentidão

- Quatro pilares **[autor]**: balanceador de carga, servidores replicados, banco
  com réplica (Master/Slave) e cache.
- Causas comuns de lentidão: falta de compressão, escritas ineficientes e falta
  de retorno imediato na tela.

### nº 13 — Dicionário de negócio antes da IA

Antes de qualquer relatório ou pergunta em linguagem natural, certificar o que
cada termo significa. Exemplo do post: "receita = pedidos menos cancelados"
**[autor]**. Na Pilar, os termos a definir são receita, margem, custo e obra
concluída.

### nº 23 — Roteamento por complexidade com aprovação humana

Do assistente Bip: o pedido simples roda local, o difícil vai para a nuvem, e um
humano aprova antes de qualquer mudança **[autor]**.

---

## D. Produto e negócio para devs (10 posts)

Posts: nº 18, 19, 20, 27, 44, 45, 47, 50, 56 e 98. Os nº 2, 38, 52 e 88 também
entram nas notas abaixo.

### Onboarding vende resultado, não funcionalidade (nº 2 e 52)

No caso Enxovaly, trocar 4 telas de funcionalidades por perguntas sobre os
objetivos da pessoa multiplicou a conversão por 5 **[autor]**.

### nº 98 — HealthyBuddy, o contraponto

- Onboarding longo demais e 7 abas, cada uma parecendo um app próprio.
- Recomendação: cortar até sobrar uma função central e encurtar o onboarding.
- Os juízos de que o app "parece vibe coded" são do autor, não verificados.
- Fonte: <https://www.instagram.com/reel/DdWkUHjTrww/>

### Login é o primeiro contato de confiança

- nº 38: redirecionar para `xyz.supabase.co` no login com Google custa
  credibilidade **[autor]**. **[repo]** `Login.tsx` e `Signup.tsx` pedem a volta
  para `/auth/callback` no próprio domínio. O domínio exibido na tela de
  consentimento do Google não foi conferido.
- nº 56: site "pronto" feito por IA sempre esconde de 15 a 20 itens de
  acabamento **[autor]**.

### nº 88 — Concorrente ProObra

Único concorrente direto na base: vende diário de obra no celular. É o mínimo
que a Pilar precisa cobrir bem no campo.

### Sem detalhe nesta passada

nº 18, 19, 20, 27 e 50.
