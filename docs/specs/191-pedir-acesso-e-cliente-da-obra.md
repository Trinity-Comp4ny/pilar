# SPEC 191: pedir acesso e aba "Cliente e acessos" da obra

Status: implementada (PR #1335). Protótipo: Sem acesso; Obra, aba Cliente e acessos.

## Pedir acesso

Quem abre uma área bloqueada via só "fale com um admin". Agora um botão avisa o administrador.

- `pedir_acesso(p_recurso)` manda uma notificação aos administradores ativos da própria empresa, com link para
  Administração, Usuários. Não concede nada: quem libera é o administrador.
- O nome da área vem de uma lista no banco. Texto livre de quem pede nunca entra no aviso.
- Um pedido por área a cada 24 horas.
- Se nenhum administrador recebe avisos do sistema, a tela diz isso em vez de confirmar o envio.
- O botão não aparece para administrador, na visualização como outro papel e quando a área não é conhecida.

## Cliente e acessos

As abas Cliente e Acessos da obra viram uma só, com três partes:

- **Portal do cliente**: quem entra e a situação do convite (administrador e coordenador). O acesso é do cliente,
  não da obra: quem entra vê todos os projetos e obras dele, e a tela diz isso.
- **Equipe no Pilar Campo**: quem edita a obra cria e revoga.
- **Conversa e solicitações**: só em obra por administração, como antes.

O endereço antigo `?tab=acessos` abre a aba nova.
