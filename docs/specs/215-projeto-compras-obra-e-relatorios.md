# SPEC 215: Página do projeto, Compras, topo da obra e Relatórios

**Data:** 2026-12-28
**Status:** Implementada
**Módulo:** Projetos, Obras, Relatórios

## Problema

Quatro telas espalhavam a mesma informação. No projeto, comentário ficava em Atividades, revisão em Histórico e visita
em outro bloco. Na obra, cotação e estoque eram abas separadas, e registrar o dia só dava certo de dentro do Diário. Os
relatórios moravam numa aba do Financeiro, e quem coordena obra ou projeto não chegava neles.

## Requisitos

### Projeto

1. **Atividade** é uma linha do tempo só: comentários, revisões, visitas, suporte, aditivos e respostas do cliente, do
   mais novo para o mais antigo, com recorte por tipo, disciplina e período.
2. **Financeiro** (antes Pagamentos) mostra ao lado o custo do projeto: equipe, despesas e margem. Só para quem já vê o
   financeiro.
3. **Cronograma** é uma aba. **Documentos** reúne o controle de versões e o Google Drive.
4. No topo ficam "Ver como o cliente" e "Editar". Portal e pausa vão para o menu "Mais ações". Retomar um projeto pausado
   continua à vista.

### Obra

5. **Compras** reúne pedidos, cotações e estoque, com uma busca. Em tela larga o comparativo da cotação aberta já aparece
   ao lado da lista; em tela estreita ele toma o lugar da lista.
6. Cada parte segue a permissão que já tinha: quem só tem estoque vê só o estoque.
7. O topo mostra situação, avanço e entrega, com "Ver como o cliente" e "Registrar dia" em qualquer aba. No celular,
   dentro do Diário, o botão flutuante continua sendo o de gravar.

### Relatórios

8. **Relatórios** tem lugar próprio no menu Gestão, com nove relatórios em quatro áreas e endereço próprio (`?r=`).
9. Cada um segue o acesso da área dele. Prazos e revisões é de administrador e coordenador, porque mostra o desempenho
   de cada responsável.
10. Dois novos: **Avanço das obras** (dinheiro só para quem vê a conta da obra) e **Funil e conversão** (valor só para
    quem vê o financeiro).
11. Endereços antigos (`#historico`, `#atividades`, `#pagamentos`, `#arquivos`, `?tab=cotacoes`, `?tab=estoque`,
    `/relatorios`, `?tab=relatorios`) continuam abrindo o lugar certo.

## Decisões

- **Comentário velho espera a página dele.** Os registros vêm de 30 em 30. Enquanto houver página anterior, comentário
  mais antigo que o último registro carregado não aparece, senão sairia fora de ordem.
- **Conversão** conta só quem teve desfecho (ganhos sobre ganhos mais perdidos). Lead em aberto não pesa contra.
- **O funil conta pela data em que o lead chegou**, não pela data em que fechou.
- **Sem mudança no banco.** Tudo usa consultas e permissões que já existiam.

## Fora do escopo

- Envio automático de relatório por e-mail.
- "Resultados com a Pilar" (o dono não quer por enquanto).

## Testes

`LinhaDoTempoProjeto.test.tsx`, `linhaDoTempo.test.ts`, `CustoDoProjeto.test.tsx`, `ObraComprasTab.test.tsx`,
`Relatorios.test.tsx`, `RelatorioFinanceiro.test.tsx`, `RelatorioObras.test.tsx` e `RelatorioFunil.test.tsx`.
