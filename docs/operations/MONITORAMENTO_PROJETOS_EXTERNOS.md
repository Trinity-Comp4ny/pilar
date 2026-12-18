# Monitoramento de projetos em fontes externas

## Fase 1: observação, não mudança de status

O Drive da empresa possui pastas registradas em `drive_pastas`. O Autodesk possui conexões **pessoais** e vínculos de recursos. Não reutilizar automaticamente o token de um usuário para toda a empresa.

A listagem autenticada do Autodesk agora retorna a evidência do item (ID, nome, última alteração e tip version se presente). O Drive retorna também a versão quando fornecida pela API. A função pura `compararArquivos` distingue baseline inicial, arquivos novos e alterações; não infere exclusão ou conclusão do projeto, nem dispara e-mail.

Fonte: documentação pública do Google Drive files (modifiedTime/version) e Autodesk Data Management (folder contents/tip versions).

## Gate de execução em segundo plano (ainda não ativado)

- Consentimento explícito por vínculo e por titular da conexão Autodesk; Drive somente sobre pasta registrada da empresa e consentimento da gestão. Revogação interrompe novas consultas.
- Persistir baseline privado por empresa, projeto, vínculo e fonte. Limitar quantidade/tamanho e expirar após desvinculação. Atualização atômica do baseline e do evento idempotente. Não usar nomes de arquivos como instruções de IA.
- Cron com limite de páginas, orçamento por empresa, backoff, lock por vínculo, timeout, heartbeat e status distinguindo erro, sem acesso e leitura completa. Não armazenar conteúdo de arquivos, tokens ou links de download no evento.
- Enviar apenas evidência nova para a fila existente de pendências (SPEC 146); leitura e revisão com as permissões de Projetos. Oferecer ao responsável a revisão de etapa, não alterar a disciplina automaticamente.
- Plano de teste: primeira leitura silenciosa, novos arquivos, novas versões, paginação incompleta, duplicados, token revogado, mudança de titular, isolamento entre escritórios, aprovação/rejeição manual.

Nenhum cron ou gravação de snapshots foi habilitado nesta fase; as comparações estão prontas para integrar o executor depois desses gates.
