# SPEC: Projeto da obra (planta, instalações e andamento por ambiente)

**Data:** 2026-12-07
**Status:** Draft
**Autor:** Matheus (direção), Claude (redação)
**Módulo:** obras

Protótipo (aprovado): https://claude.ai/artifact/APGGzdD1nMqDrm552yZb8E
Base técnica: [leitor de plantas](../architecture/leitor-de-projetos/plantas-dwg.md). Direção: DECISOES.md, 2026-12-05.

## Problema

Quem acompanha a obra não vê no sistema o que foi feito e onde, nem por onde passa a tubulação antes de furar.

## Objetivo

Subir o DWG/IFC na obra, ver a planta com ambientes e instalações e marcar o andamento ligado ao diário.

**Fora de escopo:** 3D levantado a partir do DWG; leitura de PDF, SketchUp ou TQS; orçamento ou quantitativo
automático; garantia de que é seguro furar (a planta mostra o projeto, não o executado).

## Requisitos

1. O usuário envia arquivos DWG e IFC na obra e vê o status de cada um: na fila, lendo, pronto, revisar, falhou.
2. A aba Projeto mostra a planta por pavimento, com ambientes tocáveis e camadas por disciplina.
3. Área não escrita aparece como medida ("≈") até o usuário confirmar ou editar; ambiente sem nome pede nome.
4. Prancha que não encaixa em um pavimento fica em "revisar" e o usuário escolhe o pavimento.
5. O usuário marca etapas por ambiente (alvenaria, instalações, contrapiso, revestimento, pintura) e pode
   registrar no diário do dia.
6. Com IFC: 3D do modelo e andamento por elemento.
7. O que o usuário confirmou ou marcou continua valendo quando uma revisão nova do arquivo é enviada; o que não
   casar com a revisão nova é listado, nunca apagado em silêncio.

8. Entrada dos arquivos. No aparelho, antes de enviar: formato, tamanho, repetido, cabeçalho do DWG/IFC e IFC
   cortado. Na leitura: arquivo que não abre fica em "falhou" com o motivo; arquivo que parece de outro projeto
   fica em "revisar" com o motivo, e o usuário escolhe "é desta obra" ou remove. Sinais: a prancha não se sobrepõe
   às paredes da arquitetura; cliente, endereço ou nome da obra no carimbo divergem. Nunca bloquear sozinho
   (reforma e carimbo desatualizado dão alarme falso). A taxa de acerto dos sinais ainda não foi medida.

9. Leitura ao vivo: o envio abre um modal com as etapas; pode ser fechado e a leitura segue no servidor. Ao
   terminar o último arquivo, quem enviou recebe aviso no sino.
10. Número de pendência (padrão do sistema): conta só o que depende da pessoa (arquivo para revisar ou que
    falhou) e some quando resolvido. Aparece no item do menu e no card da obra. Novidade informativa fica no sino.
11. Velocidade: o servidor lê arquivos e encaixa pranchas em paralelo (4 vCPU, mesmo custo total esperado) e
    entrega a arquitetura antes do resto.

12. A disciplina de cada arquivo é confirmada no envio, já preenchida quando o nome deixa claro.

Não funcionais:

- **Segurança / RLS:** bucket privado e tabelas novas isoladas por `empresa_id`, com a mesma regra de acesso da obra.
- **Arquivos grandes:** nos testes há DWG/IFC de até 127 MB; o limite atual é 50 MB e precisa subir só neste bucket.
- **Performance:** a tela lê só o JSON da leitura (típico 0,3 MB, máximo visto 6 MB), por pavimento.

## Critérios de aceite

- [ ] Dado um DWG enviado, quando a leitura termina, então o status é "pronto" e a planta aparece na obra.
- [ ] Dado um arquivo ilegível, então o status é "falhou", com opção de tentar de novo, e os outros seguem.
- [ ] Dado um ambiente com área medida, quando o usuário confirma, então deixa de aparecer "≈" e fica quem confirmou.
- [ ] Dado um usuário de outra empresa, quando pede o arquivo ou a leitura, então recebe zero linhas / acesso negado.
- [ ] Dado um ambiente com etapas marcadas, quando chega uma revisão do arquivo, então as marcações continuam.
- [ ] Caso de borda: obra sem arquivo mostra o estado vazio com o envio.

## Dados e contratos (proposta)

- Bucket privado `obra-projeto`.
- `obra_projeto_arquivo` (obra, nome, disciplina, revisão, status, erro).
- `obra_projeto_pavimento` (obra, nome, caminho do JSON da leitura).
- `obra_projeto_ambiente` (identidade estável, nome, área, origem escrita/medida/confirmada).
- `obra_projeto_andamento` (ambiente ou elemento IFC, etapa, status, `rdo_id` opcional, quem, quando).

## Plano de implementação

1. Envio e status (migration, bucket, RLS, tela de arquivos). Entrega utilizável sozinha só com a leitura manual.
2. Servidor de leitura (Python, fora das Edge Functions) consumindo a fila.
3. Aba Projeto (planta, pavimentos, disciplinas), atrás de flag.
4. Confirmar/editar área e nome.
5. Andamento por ambiente e ligação com o diário.
6. IFC: 3D e andamento por elemento.

## Decisões e riscos

- **Aberto:** onde hospedar o servidor de leitura e o custo mensal (pede ADR).
- **Aberto:** o `dwg2dxf` usado hoje é do LibreDWG (GPLv3); revisar a licença para uso em servidor.
- **Aberto:** se a integração Autodesk já existente serve de origem dos arquivos.
- **Risco:** identidade do ambiente entre revisões de DWG é por posição e nome; pode falhar em reforma grande.
- **Risco:** leitura fraca em planta sem área escrita e em pranchas sem arquitetura de fundo.
