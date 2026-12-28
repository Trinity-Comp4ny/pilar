# Verificação do app Pilar no Google

Tira o aviso "Google hasn't verified this app" da conexão com a Agenda (SPEC 164). O Drive
(SPEC 163) usa o mesmo cliente OAuth.

## Antes de enviar

- [ ] Política de privacidade com a seção "Google Agenda e Google Drive" publicada em produção, só depois do release do app
      (o texto descreve comportamento que ainda está em staging).
- [ ] Domínio `pilarsoft.com.br` verificado no Search Console com uma conta dona do projeto no Google Cloud.
- [ ] Tela de consentimento: nome `Pilar`, logo, e-mail de suporte, página inicial `https://pilarsoft.com.br`,
      privacidade `https://pilarsoft.com.br/privacidade`, termos `https://pilarsoft.com.br/termos`.
- [ ] A página inicial tem link visível para a política de privacidade.
- [ ] Escopos declarados, exatamente os que o código pede: `openid`, `email`, `.../auth/calendar.events`,
      `.../auth/calendar.calendarlist.readonly`, `.../auth/drive.file`.

## Justificativas (colar no formulário, em inglês)

### calendar.events

> Pilar is a management system for engineering and architecture firms. Each user may connect their own
> Google Calendar. Pilar reads events (30 days back, 60 days ahead) to show meetings in the Pilar agenda
> next to project tasks and to send an in-app reminder before each meeting. Users create, edit and delete
> meetings from Pilar, including guests and a Google Meet link, and the changes are written to their
> Google Calendar. A read-only scope is not enough because users create, edit and delete events. We do not
> request the full `calendar` scope because we never change calendar settings or sharing.

### calendar.calendarlist.readonly

> Pilar lists the calendars of the connected account (personal, work, shared) so the user can choose which
> ones appear in Pilar and in which calendar a new meeting is created. Pilar needs only their names,
> colors and access role, and never changes the calendar list. `calendar.events` alone does not allow
> listing the calendars.

## Roteiro do vídeo

YouTube, **não listado**, 2 a 3 minutos, gravado em produção com uma conta de demonstração (nada de dado
de cliente). Legendas em inglês; não precisa narrar. Antes de gravar, criar na conta Google duas agendas
(pessoal e trabalho) com dois ou três eventos fictícios.

| #   | Na tela                                                                                                                                 | Legenda                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | `pilarsoft.com.br`, rolar até o rodapé e abrir a política de privacidade, seção do Google                                               | Pilar home page and privacy policy                                    |
| 2   | Login no app com a conta de demonstração                                                                                                | Signing in to Pilar                                                   |
| 3   | Configurações > Integrações, clicar em conectar o Google Agenda                                                                         | The user chooses to connect their calendar                            |
| 4   | Tela do Google, idioma **English**: a barra de endereço inteira, com `client_id` visível; nome `Pilar`; abrir os escopos e marcar todos | OAuth consent screen, client ID and requested scopes                  |
| 5   | De volta ao Pilar: lista de agendas, ligar e desligar uma                                                                               | calendar.calendarlist.readonly: the user picks which calendars appear |
| 6   | Agenda: reuniões do Google aparecendo                                                                                                   | calendar.events: reading events                                       |
| 7   | "Nova reunião" com convidado e Meet; mostrar no Google Agenda                                                                           | calendar.events: creating an event                                    |
| 8   | Editar o horário; mostrar no Google Agenda                                                                                              | calendar.events: editing                                              |
| 9   | Excluir; mostrar no Google Agenda                                                                                                       | calendar.events: deleting                                             |
| 10  | O aviso da reunião no sino                                                                                                              | Reminder before the meeting                                           |
| 11  | Configurações > Integrações, desconectar                                                                                                | Disconnecting revokes access and deletes the copied data              |

Se o Google pedir o Drive no mesmo vídeo: conectar o Drive, mostrar o consentimento, abrir a aba Arquivos de
um projeto, enviar um arquivo e mostrar a pasta no Drive (`drive.file`).

## Enviar

Google Cloud Console > Google Auth Platform > Verification Center. Responder os e-mails do Google pela
mesma conta. Mudou um escopo depois de aprovado, pede verificação de novo.
