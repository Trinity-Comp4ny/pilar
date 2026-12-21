# Homologação do MCP em staging (SPEC 151)

Use exclusivamente um escritório e usuários de teste com dados fictícios. Não use tokens de clientes ou produção.

## Smoke repetível

`node scripts/mcp-smoke-staging.mjs` verifica a descoberta OAuth, PKCE e rejeição de tokens ausentes/inválidos.
Para testar leitura autenticada, forneça dois access tokens **OAuth do conector** via ambiente seguro, nunca em argumento, commit ou log:
- `PILAR_MCP_SMOKE_FINANCE_TOKEN`: usuário de teste autorizado a consultar financeiro.
- `PILAR_MCP_SMOKE_RESTRICTED_TOKEN`: usuário de teste de outro escritório, sem acesso ao financeiro.

O script não salva dados, não imprime payloads e aceita apenas o endpoint de staging.
Para a homologação obrigatória de leitura, execute com `PILAR_MCP_SMOKE_REQUIRE_AUTH=1 node scripts/mcp-smoke-staging.mjs`: sem os dois tokens o processo falha (exit 1), e o catálogo precisa conter somente as seis ferramentas de leitura. Execute com a escrita desabilitada.

Sem tokens os testes autenticados são explicitamente pulados; o resultado não representa homologação completa.

## Critérios manuais ainda obrigatórios

- Conectar no Claude e ChatGPT pela URL de staging, conferir o domínio de retorno, permitir e recusar o consentimento; verificar login e MFA; confirmar que as seis ferramentas são apresentadas.
- Com os dois usuários de teste, comparar os IDs dos projetos retornados com os respectivos escritórios de demonstração e tentar detalhar um ID fictício do outro escritório. Não pode haver dados cruzados.
- Com um token OAuth de teste, verificar POST/PATCH da Data API, upload no Storage e funções de escrita: todas devem negar antes de qualquer mutação. Usar exclusivamente registros fictícios descartáveis, confirmar ausência de efeitos e não fazer operações destrutivas.
- Verificar o risco de alteração de senha via Auth documentado na SPEC 151 somente com conta descartável dedicada que possa ser recuperada. Se aceitar, bloquear expansão de escrita até mitigar e repetir.
- Revogar o grant e testar token de acesso ainda válido e refresh: documentar janela de revogação e impedir novas operações de escrita antes de habilitá-las.
- A ferramenta de criação deve produzir somente uma solicitação revisável; consentimento explícito por ferramenta, auditoria, idempotência e autorização no momento da aprovação são critérios da próxima fase. Não remover o bloqueio global de escrita.

## Evidência inicial (17/12/2026)

Staging: metadados do recurso e descoberta do emissor retornaram HTTP 200, inicialização sem token e com token inválido retornaram HTTP 401 com o desafio de descoberta. Não foi utilizado token real, nem executada operação de escrita. A homologação de papéis, clientes OAuth, revogação e Auth segue pendente.

## Homologação do transporte beta sem gravar

No modo obrigatório, informe também `PILAR_MCP_SMOKE_PROJECT_FINANCE` e `PILAR_MCP_SMOKE_PROJECT_RESTRICTED`, UUIDs de projetos fictícios existentes em escritórios distintos, acessíveis ao respectivo usuário. A prova consulta o próprio projeto e nega o projeto do outro escritório em ambos os sentidos. Nenhum ID ou payload é impresso.

Depois de autorizar explicitamente o app financeiro de teste, use `PILAR_MCP_SMOKE_EXPECT_WRITE=1` junto ao modo obrigatório para validar o catálogo beta: somente o usuário autorizado deve ver a ferramenta de preparação. Uma chamada deliberadamente inválida (sem campos obrigatórios) deve ser rejeitada nos dois perfis. Não cria rascunhos. O teste ainda não substitui a preparação válida, aprovação humana, revogação e conferência de efeitos no banco fictício.

## Sondagem de alcance (18/12/2026)

O transporte usa HTTP stateless: POST JSON-RPC, GET autenticado responde 405 (não há SSE), HEAD autenticado responde 204 sem dados do escritório. Sondagens GET/HEAD sem credencial precisam receber 401 com o mesmo desafio OAuth do POST. O smoke público testa as três rotas. Uma resposta 200 de POST confirma alcance, não homologação de escrita ou autorização do projeto. A conexão OAuth e as ferramentas financeiras e de projeto são autorizações distintas.
