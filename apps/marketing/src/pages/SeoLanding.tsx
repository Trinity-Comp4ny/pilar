import { Link } from "react-router-dom";
import { BotoesCta } from "../components/BotoesCta";
import { usePageMeta } from "../lib/seo";
import { Faq, Hero } from "./Ferramentas";

const paginas = {
  escritorio: {
    caminho: "/software-de-gestao-para-escritorio-de-engenharia-e-arquitetura",
    titulo: "Software de gestão para escritório de engenharia e arquitetura",
    descricao:
      "Gerencie propostas, disciplinas, prazos e financeiro do seu escritório de engenharia e arquitetura. Acompanhe custos e rentabilidade por projeto na Pilar.",
    lede: "Da primeira proposta à última parcela, acompanhe o que foi contratado, quem é responsável por cada entrega e quanto cada projeto rende para o escritório.",
    secoes: [
      {
        titulo: "Monte a proposta por etapa ou disciplina",
        texto:
          "Organize o escopo, os valores e as parcelas da proposta. Registre aditivos junto do escopo quando o cliente pedir trabalho além do combinado.",
        link: "/funcionalidades/propostas",
        rotulo: "Ver propostas",
      },
      {
        titulo: "Coordene as entregas da equipe",
        texto:
          "Acompanhe responsáveis e prazos por disciplina. Veja o que está em execução, o que depende de outra entrega e o que precisa de atenção no cronograma.",
        link: "/funcionalidades/disciplinas",
        rotulo: "Ver disciplinas",
      },
      {
        titulo: "Acompanhe o resultado por projeto",
        texto:
          "Vincule receitas e despesas ao projeto e acompanhe as parcelas previstas e recebidas. Use essa visão para revisar o resultado dos trabalhos em andamento.",
        link: "/funcionalidades/rentabilidade",
        rotulo: "Ver rentabilidade",
      },
    ],
    faq: [
      {
        pergunta: "A Pilar atende escritórios que fazem engenharia e arquitetura?",
        resposta:
          "Sim. A equipe pode organizar projetos de arquitetura e complementares de engenharia por etapa ou disciplina, com responsável, prazo e valores no mesmo fluxo de gestão.",
      },
      {
        pergunta: "O software substitui CAD ou BIM?",
        resposta:
          "Você continua fazendo o trabalho técnico nas suas ferramentas de desenho, cálculo e modelagem. A Pilar organiza escopo, prazos, responsáveis e financeiro.",
      },
      {
        pergunta: "Como avaliar o software na demonstração?",
        resposta:
          "Leve um projeto típico do escritório. Peça para ver o caminho da proposta, a divisão das disciplinas e como receitas e despesas ficam ligadas ao projeto.",
      },
    ],
    links: [
      ["Gestão para engenharia", "/engenharia"],
      ["Gestão para arquitetura", "/arquitetura"],
      ["Checklist para avaliar um software de gestão", "/blog/software-gestao-escritorio-engenharia"],
      ["Pilar ou OrigamiFlow?", "/vs/origamiflow"],
      ["Pilar ou Rio System?", "/vs/rio-system"],
      ["Pilar ou Planno?", "/vs/planno"],
    ],
  },
  margem: {
    caminho: "/controle-de-margem-de-obra",
    titulo: "Controle de margem de obra",
    descricao:
      "Acompanhe o previsto e o realizado, organize os custos da obra e separe a taxa de administração dos gastos pagos pelo cliente. Veja como fazer na Pilar.",
    lede: "Veja onde os custos saíram do previsto enquanto a obra ainda está em andamento. Acompanhe o cronograma, os lançamentos e a prestação de contas no mesmo fluxo.",
    secoes: [
      {
        titulo: "Compare o previsto com o realizado",
        texto:
          "Acompanhe a evolução das etapas no cronograma. Quando uma etapa atrasa ou exige mais trabalho, confira as despesas vinculadas antes de atualizar sua previsão.",
        link: "/funcionalidades/cronograma-de-obra",
        rotulo: "Ver cronograma de obra",
      },
      {
        titulo: "Separe a conta da obra do caixa do escritório",
        texto:
          "Em uma obra por administração, registre a taxa como remuneração do escritório e mantenha materiais, serviços e aportes do cliente identificados para a prestação de contas.",
        link: "/funcionalidades/prestacao-de-contas",
        rotulo: "Ver prestação de contas",
      },
      {
        titulo: "Calcule a margem com a base certa",
        texto:
          "Em uma obra a preço fechado, compare a receita contratual e os custos atribuíveis. Em uma obra por administração, compare a remuneração do escritório com o custo de prestar o serviço.",
        link: "/ferramentas/calculadora-de-margem-de-obra",
        rotulo: "Calcular margem de obra",
      },
    ],
    faq: [
      {
        pergunta: "Como controlar a margem de uma obra?",
        resposta:
          "Registre as receitas e os custos da mesma obra e do mesmo período. Subtraia os custos da receita e divida o resultado pela receita para obter a margem percentual.",
      },
      {
        pergunta: "Qual é a diferença entre margem e previsto x realizado?",
        resposta:
          "Previsto x realizado mostra o desvio em relação ao plano. Margem mede quanto da receita sobra depois dos custos. Cada indicador responde a uma pergunta diferente.",
      },
      {
        pergunta: "Como a taxa de administração entra na margem?",
        resposta:
          "A taxa é receita do escritório quando remunera o serviço de gestão. Compare essa receita com os custos do escritório para prestar o serviço e mantenha os gastos pagos pelo cliente separados.",
      },
      {
        pergunta: "O controle de margem substitui o orçamento executivo?",
        resposta:
          "O orçamento executivo fornece a previsão de custos. O controle de margem usa essa referência para acompanhar o resultado conforme a obra avança.",
      },
    ],
    links: [
      ["Gestão de obra", "/gestao-de-obra"],
      ["Rentabilidade por projeto", "/funcionalidades/rentabilidade"],
      ["Como cobrar a taxa de administração de obra", "/blog/taxa-de-administracao-de-obra"],
      ["Como medir a rentabilidade de um projeto", "/blog/rentabilidade-projeto-engenharia"],
      ["Pilar ou Vobi?", "/vs/vobi"],
      ["Pilar ou Sienge?", "/vs/sienge"],
    ],
  },
};

export function SeoLanding({ tipo }: { tipo: keyof typeof paginas }) {
  const pagina = paginas[tipo];
  const tituloSeo = tipo === "margem" ? "Controle de margem de obra: previsto x realizado" : pagina.titulo;
  usePageMeta({ titulo: `${tituloSeo} | Pilar`, descricao: pagina.descricao, caminho: pagina.caminho });

  return (
    <>
      <Hero h1={pagina.titulo} lede={pagina.lede} />
      <section className="bg-paper px-5 pb-16 md:px-10 md:pb-24">
        <div className="mx-auto max-w-5xl">
          <BotoesCta local={tipo} />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {pagina.secoes.map((secao) => (
              <div key={secao.link} className="rounded-[20px] bg-card-brand-soft p-6">
                <h2 className="mb-3 text-lg font-medium text-ink">{secao.titulo}</h2>
                <p className="mb-4 text-sm leading-relaxed text-ink-soft">{secao.texto}</p>
                <Link to={secao.link} className="text-sm font-medium text-ink underline underline-offset-2">
                  {secao.rotulo}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
      <Faq itens={pagina.faq} />
      <nav aria-label="Conteúdo relacionado" className="bg-paper px-5 pb-16 md:px-10">
        <ul className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-3 text-sm text-ink">
          {pagina.links.map(([rotulo, caminho]) => (
            <li key={caminho}>
              <Link to={caminho} className="underline underline-offset-2">
                {rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
