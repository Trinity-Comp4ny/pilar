# ADR 0067: Rodar o leitor de projetos em Cloud Run Jobs

**Data:** 2026-12-07
**Status:** Accepted

## Contexto

A aba Projeto (SPEC 174) já recebe DWG e IFC, mas nada os lê. O leitor é Python, usa o `dwg2dxf` do LibreDWG e
não roda em Edge Function. Ele lê a obra inteira, porque encaixa as disciplinas umas nas outras.

Medição de 07/12/2026, num Mac de 8 núcleos e 8 GB, uma obra por vez, sem cache:

| Obra | Arquivos | Tempo | Pico de memória | Intermediários | JSON final |
|---|---|---|---|---|---|
| 191 | 2,4 MB | 10 s | 0,38 GB | 16 MB | 0,3 MB |
| 186 | 7,3 MB | 40 s | 0,37 GB | 58 MB | 0,7 MB |
| 208 | 20 MB | 3 min | 0,82 GB | 151 MB | 0,6 MB |
| 232 | 60 MB | 1 min 15 s | 0,36 GB | 122 MB | 2,4 MB |
| 308 | 78 MB | 5 min | 0,77 GB | 630 MB | 2,5 MB |
| 346 | 580 MB | 50 min | 1,37 GB | 868 MB | 27 MB |

O tempo de processador é quase igual ao tempo de relógio: o leitor usa um núcleo só.

Opções:

- **Cloud Run Jobs:** cobra só o tempo de leitura, sem servidor para manter. Demora alguns segundos para ligar.
- **Fly.io com máquina sempre ligada:** começa na hora, mas paga parado (cerca de US$ 85/mês com 8 GB em São
  Paulo, estimativa). Com 4 GB ou cobrando só pelo uso sairia menos; não foi cotado.
- **Servidor próprio:** mensalidade fixa, atualização e segurança por nossa conta. Não foi cotado.

## Decisão

Rodar o leitor em **Cloud Run Jobs**, no Google Cloud que a BEZ já usa, em `southamerica-east1`.

- Um job por obra, com 1 vCPU, 4 GiB e tempo limite de 2 h (o padrão de 10 min não basta). O disco do Cloud Run
  conta como memória, então os 4 GiB cobrem processo, arquivos e intermediários da maior obra medida.
- O envio de arquivo marca a obra para leitura. Envios seguidos viram uma leitura só, e nunca há duas da mesma obra.
- O job baixa os arquivos do bucket `obra-projeto`, grava o JSON por pavimento e o `status` de cada arquivo. A
  credencial dele fica no Secret Manager e deve ter o menor acesso possível.
- Falha ou estouro de tempo vira `falhou` com o motivo; nada fica em `lendo` para sempre.

### Custo estimado

Supondo o dobro do tempo medido no Mac (não medido no Cloud Run):

- Obra típica (cerca de 6 min): a cota grátis mensal cobre cerca de 260 a 300 leituras; depois, cerca de US$ 0,01.
- Obra como a 346 (cerca de 100 min): cerca de US$ 0,16.

Preços de tabela da faixa mais barata, achados por busca na web. O preço de São Paulo precisa ser conferido em
<https://cloud.google.com/run/pricing> antes de publicar o job.

### Licença do `dwg2dxf` (GPLv3)

O conversor roda só no nosso servidor e não é entregue ao cliente, e a GPLv3 cria obrigações na distribuição
(<https://www.gnu.org/licenses/gpl-faq.html#UnreleasedMods>). Revisar se o conversor passar a ser distribuído.
Leitura nossa, não é parecer jurídico.

### Disparo

A Edge Function `obra-projeto-ler` executa o job depois do envio. Não há chave guardada (a organização proíbe
chave de conta de serviço): o Google confia no login do Pilar por Workload Identity Federation, e qualquer
usuário autenticado só ganha `roles/run.invoker` nesse job. O risco aceito é gastar execuções; o limite de
leituras vale dentro do leitor. A execução vai sem parâmetros e o leitor percorre a fila até esvaziar.
Variáveis (não são segredo): `LEITOR_PROVEDOR` e `LEITOR_JOB`; sem elas nada é disparado.

## Consequências

**Positivas:**

- Custo perto de zero no volume inicial e cada leitura isolada das outras.

**Negativas:**

- Mais um lugar para publicar, monitorar e guardar segredo.
- Cada arquivo novo relê a obra inteira. Guardar os intermediários fica para quando o tempo incomodar.
- O JSON da maior obra (27 MB) passa do previsto na SPEC 174 (6 MB): a tela precisa carregar por pavimento.

## Decisões relacionadas

- [SPEC 174](../../specs/174-projeto-da-obra-planta-e-andamento.md)
