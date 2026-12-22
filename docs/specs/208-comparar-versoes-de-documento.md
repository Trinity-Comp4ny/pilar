# SPEC 208: comparar duas versões de um documento

Status: em implementação. Protótipo: Comparar revisões (V4). Continua a SPEC 188 e a SPEC 186.

## Problema

Quem coordena recebe a R04 e precisa achar, a olho, o que mudou desde a R03. A nota de revisão costuma vir
incompleta, e a mudança não avisada aparece na obra.

## O que entra

- **Comparar** no painel do documento, quando há duas versões ou mais. Abre com a mais nova contra a que está
  em uso; sem outra em uso, contra a anterior. Dá para trocar as duas.
- **Sobrepor**: o que saiu, o que entrou e o que é igual, cada um com sua cor e legenda.
- **Lado a lado**: as duas folhas rolam e ampliam juntas.
- Tocar na folha marca uma mudança. A marca vira apontamento (SPEC 186) com título, disciplina, versão e o
  lugar na folha já preenchidos, e a pessoa revisa antes de criar.

## Regras

- O PDF vem do Google Drive do escritório, quando o arquivo está numa pasta que a Pilar conhece. Nas outras
  origens, a pessoa escolhe o PDF no aparelho.
- A comparação acontece no navegador. Nenhum arquivo é guardado na Pilar.
- Sem IA e sem custo de créditos. A tela mostra a diferença e não diz se ela está certa.
- Marca e apontamento só para quem edita o projeto.

## Limites conhecidos

- A folha é comparada como imagem. Se o desenho mudou de lugar na prancha, tudo aparece como mudança.
- Mudança menor que um ponto da imagem (cerca de 0,4 mm numa prancha A0) não aparece.
- Marca que não virou apontamento some ao sair da tela.
- PDF com senha, DWG, RVT e IFC não abrem.

## Fora do escopo

Alinhar pranchas deslocadas, lista automática de mudanças, guardar marcas e comparar modelos 3D.

## Testes

`compararRevisoes.test.ts`, `pdfFolha.test.ts`, `CompararRevisoes.test.tsx`.
