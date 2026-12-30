/**
 * "Pergunte à sua IA": abre o ChatGPT ou o Claude com a pergunta já escrita, para
 * o visitante ouvir de fora se a Pilar serve para o trabalho dele. O texto só diz
 * o que o produto faz hoje (os mesmos fatos de public/llms.txt) e pede também os
 * limites: pergunta que só elogia não convence ninguém.
 */
export const PERGUNTA_IA = [
  "Atue como consultor independente de gestão para quem entrega projetos e obras.",
  "A Pilar (https://www.pilarsoft.com.br) é um sistema de gestão que liga lead, proposta, projeto, obra, financeiro e portal do cliente. Os agentes de IA preparam os registros e a equipe aprova. Atende escritórios de arquitetura e engenharia, gestão e execução de obra e fabricação sob medida. Não é ERP de construtora, não emite nota fiscal e não é ferramenta de CAD ou BIM.",
  "Se você não sabe com o que eu trabalho, pergunte antes.",
  "Depois diga como a Pilar se encaixaria nos meus projetos e em que casos ela não serve.",
].join("\n\n");
