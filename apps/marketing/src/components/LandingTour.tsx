import { useState } from "react";
import { Link } from "react-router-dom";
import { trackCta } from "../analytics";

const CENAS = {
  engenharia: [
    {
      id: "disciplinas",
      titulo: "Quem entrega o projeto elétrico?",
      texto: "Abra a disciplina para conferir a equipe e o prazo combinado.",
      imagem: "disciplinas.png",
      recurso: "/funcionalidades/disciplinas",
    },
    {
      id: "proposta",
      titulo: "Como montar a proposta por disciplina?",
      texto: "Organize o escopo e o valor de cada disciplina e gere a proposta no modelo do escritório.",
      imagem: "propostas.png",
      recurso: "/funcionalidades/propostas",
    },
    {
      id: "financeiro",
      titulo: "O que já entrou em cada projeto?",
      texto: "Veja os recebimentos e as parcelas vinculados ao projeto, junto dos lançamentos do escritório.",
      imagem: "financeiro.png",
      recurso: "/funcionalidades/financeiro",
    },
    {
      id: "portal",
      titulo: "O que o cliente acompanha?",
      texto: "Disponibilize disciplinas, entregas e arquivos para o cliente consultar no portal.",
      imagem: "portal-projetos.jpg",
      recurso: "/funcionalidades/portal-de-projetos",
    },
  ],
  arquitetura: [
    {
      id: "aditivos",
      titulo: "O cliente pediu mais um ambiente?",
      texto: "Confira a proposta e registre a mudança como aditivo ao escopo.",
      imagem: "propostas.png",
      recurso: "/funcionalidades/escopo-e-aditivos",
    },
    {
      id: "briefing",
      titulo: "Onde fica o contato com o cliente?",
      texto: "Acompanhe a oportunidade no funil, registre as conversas e abra a proposta a partir do lead.",
      imagem: "leads.png",
      recurso: "/funcionalidades/crm",
    },
    {
      id: "cronograma",
      titulo: "Em que etapa está cada projeto?",
      texto: "Veja entregas, responsáveis e prazos da carteira no cronograma.",
      imagem: "projetos.png",
      recurso: "/funcionalidades/cronograma",
    },
    {
      id: "portal",
      titulo: "O que o cliente acompanha?",
      texto: "Disponibilize entregas e arquivos para o cliente consultar no portal.",
      imagem: "portal-projetos.jpg",
      recurso: "/funcionalidades/portal-de-projetos",
    },
  ],
  "gestao-de-obra": [
    {
      id: "diario",
      titulo: "O que avançou na obra?",
      texto: "Acompanhe as frentes de trabalho e consulte o diário.",
      imagem: "obra.png",
      recurso: "/funcionalidades/diario-de-obra",
    },
    {
      id: "prestacao-de-contas",
      titulo: "Onde foi aplicado o dinheiro?",
      texto: "Veja como o cliente consulta despesas e comprovantes no portal.",
      imagem: "portal-financeiro.jpg",
      recurso: "/funcionalidades/prestacao-de-contas",
    },
  ],
  marcenaria: [
    {
      id: "etapas",
      titulo: "Em que etapa está o pedido?",
      texto: "Coordene as etapas do pedido, com prazo e responsável pela montagem.",
      imagem: "projetos.png",
      recurso: "/funcionalidades/disciplinas",
    },
    {
      id: "orcamentos",
      titulo: "Quais orçamentos estão abertos?",
      texto: "Organize os orçamentos em negociação e consulte a data combinada de instalação.",
      imagem: "leads.png",
      recurso: "/funcionalidades/crm",
    },
  ],
  marmoraria: [
    {
      id: "pedidos",
      titulo: "Quando é a instalação?",
      texto: "Acompanhe o orçamento da bancada, a visita de medição, a instalação e a parcela a receber.",
      imagem: "projetos.png",
      recurso: "/funcionalidades/cronograma",
    },
    {
      id: "orcamentos",
      titulo: "Quais orçamentos estão abertos?",
      texto: "Veja cada pedido de orçamento no funil e o que ainda dá para fechar.",
      imagem: "leads.png",
      recurso: "/funcionalidades/crm",
    },
  ],
  "sob-medida": [
    {
      id: "marmorarias",
      titulo: "Marmorarias",
      texto: "Acompanhe o orçamento da bancada, a visita de medição, a instalação e a parcela a receber.",
      imagem: "projetos.png",
      recurso: "/funcionalidades/cronograma",
    },
    {
      id: "marcenarias",
      titulo: "Marcenarias",
      texto: "Coordene as etapas do pedido, com prazo e responsável pela montagem.",
      imagem: "projetos.png",
      recurso: "/funcionalidades/disciplinas",
    },
    {
      id: "moveis-planejados",
      titulo: "Móveis planejados",
      texto: "Organize os orçamentos em negociação e consulte a data combinada de instalação.",
      imagem: "leads.png",
      recurso: "/funcionalidades/crm",
    },
  ],
};

export function LandingTour({ publico }: { publico: keyof typeof CENAS }) {
  const cenas = CENAS[publico];
  const [id, setId] = useState(cenas[0].id);
  const atual = cenas.find((cena) => cena.id === id) ?? cenas[0];

  return (
    <section className="bg-card-brand-soft px-5 py-16 md:px-10">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-3xl font-medium tracking-tight text-ink md:text-4xl">
          Veja um trabalho acontecer na Pilar
        </h2>
        <p className="mt-2 text-sm text-ink-muted">Telas da Pilar com dados de demonstração.</p>
        {cenas.length > 1 && (
          <nav aria-label="Etapas da demonstração" className="my-5 flex flex-wrap gap-2">
            {cenas.map((cena) => (
              <button
                key={cena.id}
                type="button"
                aria-current={atual.id === cena.id ? "step" : undefined}
                onClick={() => {
                  setId(cena.id);
                  trackCta("abrir_cena", `${publico}_${cena.id}`);
                }}
                className="rounded-control border border-paper-border bg-frame px-4 py-2 text-sm text-ink aria-current:bg-card-brand"
              >
                {cena.titulo}
              </button>
            ))}
          </nav>
        )}
        <div
          className="mt-5 grid items-center gap-6 rounded-2xl bg-frame p-5 md:grid-cols-[1fr_2fr] md:p-8"
          aria-live="polite"
        >
          <div>
            <h3 className="text-xl font-medium text-ink">{atual.titulo}</h3>
            <p className="mt-2 text-ink-soft">{atual.texto}</p>
            <Link to={atual.recurso} className="mt-4 inline-block font-medium text-ink underline">
              Conheça o recurso
            </Link>
          </div>
          <a
            href={`/screens/${atual.imagem}`}
            className="block"
            aria-label={`Ampliar tela de demonstração de ${atual.titulo}`}
          >
            <img
              loading="lazy"
              src={`/screens/${atual.imagem}`}
              alt={`Tela de exemplo da Pilar: ${atual.titulo}`}
              className="w-full rounded-xl border border-paper-border"
            />
          </a>
        </div>
      </div>
    </section>
  );
}
