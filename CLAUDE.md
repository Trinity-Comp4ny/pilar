# Pilar — Claude Context

## Scripts

```
npm run dev           # ambiente local completo: Supabase + migrations pendentes + functions + app + LP marketing
npm run dev:app        # só o Vite do app (sem Supabase/functions/LP)
npm run dev:marketing  # só o Vite da LP (apps/marketing)
npm run dev:mock       # tela ao vivo SEM Docker: Supabase simulado com dado seed (docs/design/DEV_MOCK.md)
npm run dev:all        # app + LP juntos, sem Supabase (front puro, mais rápido, não exige Docker)
npm run dev:local      # Supabase + migrations pendentes + functions + app (sem LP marketing)
npm run build:strict # Build com typecheck
npm run typecheck    # tsc sem emitir
npm run test         # Vitest watch
npm run test:run     # Vitest CI
npm run gen:types    # tipos do banco de STAGING (default seguro, ADR 0007)
npm run gen:types:local          # tipos do banco LOCAL (após criar migration no dev local)
npm run db:push:staging          # aplica migrations em staging (só as que já estão em origin/staging)
npm run functions:deploy:staging # deploya edge functions em staging
```

`npm run dev` (e `dev:local`) aplicam as migrations pendentes no banco local
automaticamente (`supabase migration up`, incremental, não apaga dados): criou
migration, é só rodar/reiniciar o `dev` e ela entra. Para os tipos refletirem o
schema local, rode `gen:types:local` e commite o `types.ts`: é o mesmo resultado
que o CI confere (job `types-sync`, banco local montado das migrations).

**Migration só chega ao banco de staging depois do merge**, pelo deploy do CI. Não
rode `db:push:staging` (nem `apply_migration` via MCP) a partir de branch de
feature: o histórico do banco fica à frente do Git e o próximo deploy de staging
falha com "Remote migration versions not found" até o PR entrar (13/10, PR #590).
O `db:push:staging` recusa migration que não está em `origin/staging`.

`npm run dev` exige Docker rodando (sobe o Supabase local). Pra trabalhar só no
front sem Docker, use `dev:app` (só o app) ou `dev:all` (app+LP).

Comando que muta banco ou funções exige ambiente explícito e passa por
`scripts/supabase-target.sh`. Produção só com `ALLOW_PROD_DB_PUSH=true`. Ver ADR 0007.

## Módulos ativos (produção)

Dashboard, Projetos (Escopos + Aditivos), Propostas, Leads, Clientes,
Financeiro (Visão/Fluxo/Mensal/Folha/Faturas/Contas), Pessoas, Mapa,
Relatórios, Portal Cliente.

## Módulos dormentes (código existe, não usar em features novas sem avisar)

- Financeiro: Projeção de caixa, Aging, DRE, Rentabilidade, WIP
- Timesheet, Capacidade, Templates, Metas, Planejamento
- IA Hub: todas as 11 edge functions `ai-*`
- Asaas por empresa: removido (DECISOES 2026-11-03). O Asaas da plataforma (assinatura e pacote de tokens) segue ativo

## Padrões

- Português BR em UI/comentários; inglês em commits/branches/PRs
- `useToast` do shadcn para feedback — sem `alert()`
- Early returns; sem `console.log` em código final
- RLS em toda tabela nova; testar com `auth.uid()` correto
- Edge Functions seguem padrão `_shared/cors.ts` + rate limiting por empresa

## UI e design system

Antes de escrever QUALQUER UI (tela, modal, componente), consultar
`docs/design/PILAR_DESIGN_SYSTEM.md`: é o contrato visual (o que existe, quando
usar, o que é proibido). Regras que valem sempre:

- Página nova usa `PilarPage`; modal de formulário usa `FormDialog` (largura só
  `sm`/`md`/`lg`). Não remontar `PageLayout`+`PageHeader` nem `DialogContent`+footer à mão.
- Cor só por token semântico de `src/styles/tokens.css`. Nunca paleta crua
  (`bg-red-100`, `text-amber-700`); o ESLint barra.
- Botão primário é `variant="brand"`, nunca `className="bg-brand..."`. Status via
  `StatusBadge` do registry (`src/lib/status.ts`). Dinheiro/data via `@/lib/format`.
  Exclusão via `ConfirmDialog`. Campo de dinheiro via `MoneyInput`.
- Nada troca bruto: regras de movimento em `docs/design/MOVIMENTO.md`.
- Dado carregando é `Esqueleto` com a forma do que vem, nunca spinner (ADR 0069).
  `Button loading`/`BusyMark` inline; `PageLoader` só em processo sem formato (gerar PDF);
  `EntryVeil` na entrada. Nunca `Loader2` nem `animate-spin` (teste de varredura reprova).
- Componente genérico faltando e repetido 3+ vezes: promover (regra dos 3 usos,
  ADR 0008), não copiar. Regra de domínio: escrever à mão.
- Tabela plana (listagem com ordenação/seleção) usa `DataTable`
  (`src/components/data/DataTable.tsx`, sobre `@tanstack/react-table`), não
  `<table>` à mão. Empty/erro ricos via os slots `emptyState`/`errorState`.
  Exceção: tabela server-side + agrupada + scroll infinito (ex. `LancamentosTable`)
  fica custom. Matemática de timeline/Gantt vem de `src/lib/cronograma.ts`, nunca
  reimplementada na tela. Ver [ADR 0020](docs/architecture/adr/0020-headless-sim-widget-estilizado-nao.md)
  e [SPEC 041](docs/specs/041-adocao-tanstack-table-e-consolidacao-gantt-kanban.md):
  headless (TanStack/dnd-kit) sim, widget estilizado (DHTMLX/ag-Grid) não.
- **Nada de botão ou link solto na página (REGRA DO DONO, 16/12).** Todo botão e link visível
  serve a quem está usando a tela e faz parte de um bloco que já existe (CTA, rodapé, ação
  da tela). O que é para máquina (agente de IA, robô, SEO) não aparece para o visitante: vai
  em arquivo ou metadado (`llms.txt`, `<head>`, sitemap), mesmo que uma auditoria ou um
  prompt peça o link na página. Nesse caso, avisar antes e propor o caminho invisível.

## Mudança visual: antes e depois no PR (REGRA DO DONO)

Todo PR (ou fase) que muda a aparência de uma tela mostra **antes e depois** no corpo.
**O PR só é aberto depois que a imagem existe e vai embutida no corpo** (uma imagem lado a
lado "ANTES | DEPOIS", fixada por SHA, 1440px; mobile 390px se o layout mobile muda). "Sem
Docker" não dispensa: use mock do Supabase ou Playwright. Nunca abrir PR visual "sem print".
Antes = `origin/staging` numa worktree separada, nunca de memória. Só dado seed. Editar o corpo
com `gh pr edit --body-file`. PR visual sem imagem no corpo está incompleto.
**Passo a passo (SHA, pastas, worktree, label `atualizar-visual`): `docs/design/ANTES_DEPOIS_PR.md`.**

## O dono trabalha pelo celular (REGRA DO DONO)

O Matheus acompanha as sessões pelo app do Claude no celular. Nunca dar como próximo
passo algo que exige computador: baixar artifact do GitHub, copiar arquivo, rodar
comando local, abrir DevTools. Resolver daqui (sessão, workflow, ferramenta do
GitHub) ou, se não houver jeito, oferecer uma ação que caiba no celular (pôr uma
label, aprovar, clicar num link).

- Regressão visual reprovou por mudança de propósito: pôr a label `atualizar-visual`
  no PR (a sessão consegue pela ferramenta do GitHub). O workflow
  `atualizar-referencias-visuais.yml` regrava as referências no runner Linux,
  commita na branch e dispara o CI de novo. Ver `e2e/visual/README.md`.
- Imagem para ele ver vai inline (arquivo enviado na conversa ou artifact), não como
  caminho local.

## Chat e conector MCP andam juntos (REGRA DO DONO)

Ação nova ou melhorada no chat (`ai-chat`) sai também no conector (`mcp`), e o contrário, com os mesmos campos e
regras. Registrar em `supabase/functions/_shared/catalogo-acoes.ts`; diferença que fica precisa de motivo escrito lá.
`src/lib/catalogoAcoes.test.ts` reprova ação fora do catálogo.

## Documentação

Toda a documentação vive em `docs/`, organizada por tema com índices navegáveis.
Comece por `docs/README.md` (índice mestre).

**Decisões de direção do CEO: `docs/strategy/DECISOES.md`** (log vivo, mais recente primeiro).
Toda decisão de direção nova entra lá na hora; quando conflitar com doc de estratégia mais
antigo, vale o DECISOES.md. Os agentes de time (`.claude/agents/`) leem esse arquivo antes de
qualquer análise (protocolo escrito nos próprios agentes). Decisão sensível (segurança, marca)
fica fora do repo público, na memória do projeto. Temas: `strategy/` (produto, ICP,
roadmap, **pricing**, concorrência), `security/` (segurança, compliance, auditoria),
`operations/` (deploy, DR, incident, runbooks, monitoring), `architecture/` (ADRs),
`legal/`. Inteligência de mercado em `research/` (índice `research/INDEX.md`).

## Marca (copy, landing, UI text, material de venda)

Antes de escrever QUALQUER texto voltado ao usuário — landing, microcopy de UI,
e-mail, deck, anúncio — consultar `brand/BRAND.md` (índice) e o arquivo específico:
voz/tom → `brand/voice-tone.md`, visual → `brand/visual.md`, mensagens → `brand/messaging.md`,
público → `brand/personas.md`. Cor/token: a verdade é `src/styles/tokens.css`.

- Tagline: "Gestão para quem entrega projetos e obras." (DECISOES.md, 2026-12-10; superou a de 2026-11-24). IA é recurso, não título. "Do contrato à execução, num fluxo só." saiu: não usar como frase de marca. Agentes são o primeiro pilar, sem slogan próprio: "A IA prepara. O sistema confere. Você aprova." saiu (DECISOES.md, 2026-12-10). Lucro e prazo são prova, não promessa-mãe (DECISOES.md, 2026-10-28).
- ICP: quem vende projeto e executa, em três tipos de negócio (DECISOES.md, 2026-11-24): escritórios
  de projeto (engenharia multidisciplinar e arquitetura), gestão e execução de obra (gerenciadora,
  obra por administração) e projeto e fabricação sob medida (marcenaria, planejados, marmoraria).
  NÃO ERP de construtora/incorporadora.
- Voz: direta, técnica na medida, confiante, sem hype. Ver palavras banidas em voice-tone.md.

## DB

368 migrations em `supabase/migrations/`, dois esquemas convivendo: 000..029 (antigo) e
timestamp 2026*. Tipos gerados em `src/integrations/supabase/types.ts`.
Rodar `npm run gen:types:local` após qualquer migration, e commitar o `types.ts`. O CI **valida
isso**: o job `types-sync` (Fase 1 do `docs/operations/PLANO_ENGENHARIA_2026-07.md`, já
implementada) bloqueia o merge quando o `types.ts` commitado diverge do schema das
migrations. Esquecer de rodar o `gen:types` reprova o PR, não vaza para runtime.

## Git, branches e release (REGRA INQUEBRÁVEL)

Aplicar sempre, sem perguntar. Repo permite squash e rebase, BLOQUEIA merge commit.

- Feature/fix nasce de `origin/staging`, PR SEMPRE para `staging`; zero commit direto em `staging`/`main`.
- Merge de feature: `gh pr merge <n> --rebase --delete-branch` (curar commits antes).
- NUNCA PR direto `staging`→`main`. Release: branch `release/staging-AAAA-MM-DD[-slug]` de `origin/main`,
  `git read-tree --reset -u origin/staging`, `git commit --no-verify`, PR para `main`,
  `gh pr merge <n> --admin --squash --delete-branch`, só com TODOS os checks verdes.
- Commit de feedback do Ultra leva `Feedback: <id>`; issue resolvida leva `Closes #N`.
- Após cada merge: deletar branch local e remota, `staging` + `git pull --ff-only`. Só `main` e `staging` sobrevivem.
- Após release: `git diff --stat origin/main origin/staging` vazio.
- Bug em produção sem release inteiro: hotfix (`docs/operations/HOTFIX.md`, `scripts/hotfix.sh`). Sempre com espelho em `staging`.
  **Detalhe e motivos: `docs/operations/GIT_E_RELEASE.md`.**

## Economia de tokens (sessões longas são o maior custo)

- Sessão grande custa a cada turno (o contexto inteiro é relido). Ao terminar uma tarefa ou mudar
  de assunto, avise que vale `/clear` (ou `/compact` com foco) em vez de seguir na mesma conversa.
- Navegador: prefira `read_page`/`get_page_text`/`find` a screenshot; screenshot só para validar
  visual, com `scale` ≤ 0.5. Não usar `zoom` com `save_to_disk` repetidas vezes. Cada imagem entra no
  contexto até o fim da sessão. Não encadear `screenshot` a cada passo dentro de `browser_batch`:
  um só, no fim.
- Não ler `src/integrations/supabase/types.ts` inteiro (364 KB): Grep pelo tipo. Ler arquivo grande
  com `offset`/`limit`. Varredura ampla de código vai para subagente `Explore`.
- Saída de comando enxuta: `--reporter=dot` no vitest, `tsc --noEmit | head -40`, `git diff --stat`
  antes do diff inteiro. O hook do RTK já resume a saída de Bash.

# Compact instructions

Ao compactar, preservar: tarefa em andamento, arquivos alterados, decisões tomadas, erros ainda
abertos e próximos passos. Descartar saída bruta de ferramentas e screenshots.
