# Legal

Documentos legais e de privacidade. ← [voltar ao índice](../README.md)

| Documento                                    | Status                                      | O que é                                                                                                                |
| -------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [PRIVACY_POLICY.md](./PRIVACY_POLICY.md)     | ⚠️ Superado pela v2.0 ao vivo (2026-11-10)  | Rascunho antigo. A política publicada e completa é `apps/marketing/src/pages/Privacidade.tsx` (v2.0)                   |
| [TERMS_OF_SERVICE.md](./TERMS_OF_SERVICE.md) | ⚠️ Superado pela v2.0 ao vivo (2026-11-10)  | Rascunho antigo. O Termos publicado (v2.0, com o Anexo de Tratamento de Dados) é `apps/marketing/src/pages/Termos.tsx` |
| [COOKIE_POLICY.md](./COOKIE_POLICY.md)       | 🚧 Rascunho; tabela de cookies já publicada | A seção 7 de `/privacidade` (v2.0) traz a tabela de cookies; este texto longo ainda não tem página própria             |
| [SUBPROCESSADORES.md](./SUBPROCESSADORES.md) | ✅ v1, 2026-09-08                           | Lista pública dos fornecedores que processam dado pessoal em nome do Pilar                                             |
| [RIPD.md](./RIPD.md)                         | ✅ v1, 2026-10-13                           | Relatório de Impacto à Proteção de Dados: tratamento, riscos, controles e plano dos riscos residuais                   |

## Identidade legal

Quem opera o Pilar é **MATHEUS PREZIA REZENDE TECH LTDA**, CNPJ **63.418.862/0001-59**, com sede
na Rua Pedro Salido Nogueira, 63, Casa 10, Solar das Esmeraldas, Marília, SP, CEP 17516-545.
Encarregado pelo tratamento de dados (LGPD art. 41): **Matheus Prezia Rezende**,
`privacidade@pilarsoft.com.br`. A marca visível continua sendo "Pilar"; não citamos Trinity
Company nem Labrynth AI.

Fonte única dos dados: `apps/marketing/src/lib/empresa.ts`, usada por `/privacidade` (controlador
e encarregado) e `/termos` (parte do contrato). O rodapé do site não mostra razão social, CNPJ nem
endereço, por decisão do CEO (2026-11-10); o Decreto 7.962/2013 (art. 2º) pede esses dados "em
local de destaque", e hoje eles ficam nas duas páginas legais, linkadas no rodapé.
O JSON-LD de `apps/marketing/index.html` repete razão social, CNPJ e endereço. Mudou algum dado:
atualizar os dois lugares. Os `.md` desta pasta são rascunho/referência, não o que está ao vivo.

Até 2026-11-10 a política e os Termos diziam "razão social e CNPJ em regularização" (risco aceito
pelo CEO em 2026-08-18). Encerrado com o CNPJ acima.

- O **Termos de Uso** publicado ainda não passou por revisão de advogado (não
  cobre nuances contratuais específicas do setor nem tem foro definitivo).
  Contratar essa revisão continua pendente, agora com mais urgência por já
  estar ao vivo.
- E-mail de contato em `/privacidade`, `/termos` e nos documentos:
  `privacidade@pilarsoft.com.br`. Essa caixa precisa existir e ser monitorada:
  usuários já podem estar mandando pedido de exclusão/exportação de dados
  (LGPD Art. 18) pra ela a partir de agora.

### Revisão de 2026-12-22 (v2.2, publicar com o release)

- `/privacidade` passa a dizer que a medição de uso do PostHog no app logado se apoia em legítimo
  interesse, com oposição em Configurações → Privacidade, e que o site segue só com consentimento
  (DECISOES 2026-11-27). Em `staging` o app já registrava o aceite como v2.2 com a página na v2.1.
- **Publicar o site junto com o release do app:** até lá, produção mede o app só com consentimento e a
  v2.1 no ar está correta.
- **No mesmo dia a página voltou para a v2.1**, para o site poder sair antes do app. No release do app:
  trazer de volta o texto da v2.2 (commit 7ca78e0d) e ajustar `Privacidade.test.ts`.
- Pendente: aviso por e-mail aos administradores (seção 12 da política), revisão de advogado e teste
  de legítimo interesse no RIPD.

### Revisão de 2026-11-10 (parecer LGPD)

- `/privacidade` reescrita (v2.0): papéis controlador/operador, base legal por dado, agentes de IA,
  todos os operadores com localização, transferência internacional dita como está (garantias do
  art. 33 em formalização), retenção conferida no código, tabela de cookies e os 12 direitos.
  Saíram duas afirmações falsas da v1: "hospedados em São Paulo" e "todos sob contrato com
  cláusulas LGPD".
- Google Tag Manager do app só carrega com consentimento de análise (`src/lib/gtm.ts`); antes
  carregava em toda página pelo `index.html`. Google Fonts trocado por Inter autohospedada.
- Aviso do áudio do Pilar Campo passa a dizer que a transcrição é feita por IA (Google Gemini).
- `/termos` v2.0 (vale para contas antigas a partir de 2026-12-10, cumprindo o aviso de 30 dias da
  v1): agentes de IA e responsabilidade técnica (ART/RRT), créditos de IA (cota do plano expira no
  ciclo, comprado não expira, desistência em 7 dias se não usado), acesso do suporte, teto de
  responsabilidade (12 meses pagos), reajuste com 30 dias, foro do domicílio do Cliente e o Anexo
  de Tratamento de Dados Pessoais (substitui o `DPA_TEMPLATE.md` como DPA padrão). `TERMS_VERSION`
  passou a 2.0.
- Portal do cliente, link de cotação e Pilar Campo mostram quem é o controlador e o link da política
  (`src/components/legal/AvisoPrivacidadeConvidado.tsx`).
- Obrigações novas que os Termos v2 criam e precisam de processo: avisar por e-mail os
  administradores 30 dias antes de reajuste, de mudança material e de fornecedor novo (Anexo A5), e
  avisar incidente ao Cliente em até 2 dias úteis (Anexo A8).
- Registro de acesso do Marco Civil (art. 15): migration `20261211000000_registros_acesso_marco_civil`
  grava IP, data e hora de cada login no app (`auth.sessions`), no portal do cliente e no Pilar
  Campo, guarda 6 meses e entra na exportação de dados do titular. A política passou a 2.1 com
  esse prazo (a 2.0 prometia o registro sem o sistema guardar).
- Aviso dos Termos aos administradores: edge function `aviso-legal-admins` e cartão "Avisos
  legais" na aba Pedidos LGPD do ultra admin (conferir e enviar, sem duplicar quem já recebeu).
- Banner de cookies com "Recusar" e "Aceitar" do mesmo peso visual (Guia de Cookies da ANPD).
- Aceite dos Termos v2 dentro do app (2026-11-11): o administrador da conta vê uma faixa
  ("Agora não" / "Li e aceito") até a vigência (`TERMS_VIGENCIA_ISO` em `src/lib/legalVersions.ts`)
  e, depois dela, uma janela que só fecha com o aceite. Grava em `terms_acceptances` com source
  `reaceite`. Membro da equipe não precisa reaceitar. Aviso por e-mail enviado em 2026-11-11.
  Próxima mudança material: subir `TERMS_VERSION` e `TERMS_VIGENCIA_*` juntos e repetir o aviso.
- **Identidade e encarregado já publicados:** CNPJ e contato do encarregado constam na seção
  "Identidade legal" acima e nas páginas públicas. Não reutilizar um checklist antigo que os trate
  como pendentes.
- **Ainda pendente:** comprovação/avaliação dos DPAs e mecanismos de transferência internacional
  por fornecedor (Resolução ANPD 19/2024), processo de aviso prévio de novos subprocessadores
  e revisão de Termos/DPA/Política por advogado.
- **Divergência publicada a revisar:** `apps/marketing/src/pages/Termos.tsx`, seção A6,
  afirma que as garantias internacionais são adotadas; `Privacidade.tsx`, seção 5,
  informa que sua formalização ainda está em andamento. Não afirmar conclusão contratual
  sem evidência; revisão jurídica deve alinhar ambos.
- **Hospedagem:** Supabase de produção em São Paulo, staging em `us-west-2`; migração
  gradual Vercel → Firebase Hosting ainda não concluída em 19/11/2026.
  Avaliar tratamento de dados em staging e aviso de fornecedores antes do cutover.

O **mecanismo técnico de consentimento de cookies já está ativo em produção**,
independente do CNPJ. Ver [SPEC 048](../specs/048-consentimento-cookies.md) e
[ADR 0022](../architecture/adr/0022-consentimento-cookies-client-side.md).

> Compliance operacional (SOC2, ISO, DPAs, ROPA) fica em [`../security/COMPLIANCE.md`](../security/COMPLIANCE.md).
