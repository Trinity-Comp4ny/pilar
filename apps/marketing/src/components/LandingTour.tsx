import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { trackCta } from "../analytics";
import { PUBLICOS_NAV } from "../lib/navegacao";

const CENAS = {
  home: [
    { id: "proposta", titulo: "O que foi combinado?", texto: "Consulte o escopo e os valores na proposta.", imagem: "propostas.png", recurso: "/funcionalidades/propostas" },
    { id: "prazos", titulo: "Quem cuida da próxima entrega?", texto: "Confira os prazos e responsáveis de cada disciplina.", imagem: "disciplinas.png", recurso: "/funcionalidades/disciplinas" },
    { id: "financeiro", titulo: "Quanto falta receber?", texto: "Acompanhe os lançamentos e consulte as parcelas do projeto.", imagem: "financeiro.png", recurso: "/funcionalidades/financeiro" },
    { id: "campo-e-cliente", titulo: "O que avançou na obra?", texto: "Veja no portal o andamento disponibilizado ao cliente.", imagem: "portal-obras.jpg", recurso: "/funcionalidades/portal-de-obras" },
  ],
  engenharia: [
    { id: "disciplinas", titulo: "Quem entrega o projeto elétrico?", texto: "Abra a disciplina para conferir a equipe e o prazo combinado.", imagem: "disciplinas.png", recurso: "/funcionalidades/disciplinas" },
  ],
  arquitetura: [
    { id: "aditivos", titulo: "O cliente pediu mais um ambiente?", texto: "Confira a proposta e registre a mudança como aditivo ao escopo.", imagem: "propostas.png", recurso: "/funcionalidades/escopo-e-aditivos" },
  ],
  "gestao-de-obra": [
    { id: "diario", titulo: "O que avançou na obra?", texto: "Acompanhe as frentes de trabalho e consulte o diário.", imagem: "obra.png", recurso: "/funcionalidades/diario-de-obra" },
    { id: "prestacao-de-contas", titulo: "Onde foi aplicado o dinheiro?", texto: "Veja como o cliente consulta despesas e comprovantes no portal.", imagem: "portal-financeiro.jpg", recurso: "/funcionalidades/prestacao-de-contas" },
  ],
  "sob-medida": [
    { id: "marmorarias", titulo: "Marmorarias", texto: "Acompanhe o orçamento da bancada, a visita de medição, a instalação e a parcela a receber.", imagem: "projetos.png", recurso: "/funcionalidades/cronograma" },
    { id: "marcenarias", titulo: "Marcenarias", texto: "Coordene as etapas do pedido, com prazo e responsável pela montagem.", imagem: "projetos.png", recurso: "/funcionalidades/disciplinas" },
    { id: "moveis-planejados", titulo: "Móveis planejados", texto: "Organize os orçamentos em negociação e consulte a data combinada de instalação.", imagem: "leads.png", recurso: "/funcionalidades/crm" },
  ],
};

export function SolucoesSection() {
  return (
    <section id="solucoes" className="scroll-mt-28 bg-paper px-5 py-16 md:px-10">
      <div className="mx-auto max-w-6xl">
        <h2 className="mb-7 text-3xl font-medium tracking-tight text-ink md:text-4xl">Encontre a Pilar na sua rotina</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {PUBLICOS_NAV.map((grupo) => (
            <article key={grupo.grupo} className="rounded-3xl border border-paper-border bg-frame p-6">
              <h3 className="mb-4 text-lg font-medium text-ink">{grupo.grupo}</h3>
              {grupo.links.map((link) => (
                <Link key={link.to} to={link.to} className="mb-3 block rounded-xl py-1 text-ink underline-offset-4 hover:underline"
                  onClick={() => trackCta("abrir_solucao", link.to)}>
                  {link.rotulo}
                  <span className="block text-sm text-ink-muted">{link.resumo}</span>
                </Link>
              ))}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LandingTour({ publico = "home" }: { publico?: keyof typeof CENAS }) {
  const { hash, pathname } = useLocation();
  const cenas = CENAS[publico];
  const atual = cenas.find((cena) => hash === `#${cena.id}`) ?? cenas[0];

  useEffect(() => {
    const destino = hash === "#solucoes" && publico === "home" ? "solucoes" : "demonstracao";
    if (destino === "demonstracao" && hash !== "#demonstracao" && !cenas.some((cena) => hash === `#${cena.id}`)) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(destino)?.scrollIntoView?.());
    return () => window.cancelAnimationFrame(frame);
  }, [cenas, hash, publico]);

  return (
    <section id="demonstracao" className="scroll-mt-28 bg-card-brand-soft px-5 py-16 md:px-10">
      <div id={atual.id} className="mx-auto max-w-6xl scroll-mt-28">
        <h2 className="text-3xl font-medium tracking-tight text-ink md:text-4xl">Veja um trabalho acontecer na Pilar</h2>
        <p className="mt-2 text-sm text-ink-muted">Telas da Pilar com dados de demonstração.</p>
        {cenas.length > 1 && (
          <nav aria-label="Etapas da demonstração" className="my-5 flex flex-wrap gap-2">
            {cenas.map((cena) => (
              <Link key={cena.id} to={`${pathname}#${cena.id}`} aria-current={atual.id === cena.id ? "step" : undefined}
                onClick={() => trackCta("abrir_cena", `${publico}_${cena.id}`)}
                className="rounded-full border border-paper-border bg-frame px-4 py-2 text-sm text-ink aria-current:bg-card-brand">
                {cena.titulo}
              </Link>
            ))}
          </nav>
        )}
        <div className="mt-5 grid items-center gap-6 rounded-3xl bg-frame p-5 md:grid-cols-[1fr_2fr] md:p-8" aria-live="polite">
          <div>
            <h3 className="text-xl font-medium text-ink">{atual.titulo}</h3>
            <p className="mt-2 text-ink-soft">{atual.texto}</p>
            <Link to={atual.recurso} className="mt-4 inline-block font-medium text-ink underline">Conheça o recurso</Link>
          </div>
          <a href={`/screens/${atual.imagem}`} className="block" aria-label={`Ampliar tela de demonstração de ${atual.titulo}`}>
            <img loading="lazy" src={`/screens/${atual.imagem}`} alt={`Tela de exemplo da Pilar: ${atual.titulo}`}
              className="w-full rounded-xl border border-paper-border" />
          </a>
        </div>
      </div>
    </section>
  );
}

export function CampoECliente() {
  return (
    <section className="bg-paper px-5 py-14 md:px-10">
      <div className="mx-auto max-w-6xl">
        <h2 className="mb-6 text-3xl font-medium tracking-tight text-ink">O que sua equipe registra. O que o cliente acompanha.</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <Link to="/campo" className="rounded-2xl border border-paper-border p-4">
            <img loading="lazy" src="/screens/obra.png" alt="Registros da obra na Pilar" className="rounded-xl" />
            <span className="mt-3 block font-medium text-ink underline">Conheça o Pilar Campo</span>
          </Link>
          <Link to="/portal" className="rounded-2xl border border-paper-border p-4">
            <img loading="lazy" src="/screens/portal-obras.jpg" alt="Acompanhamento da obra no Portal do Cliente" className="rounded-xl" />
            <span className="mt-3 block font-medium text-ink underline">Conheça o Portal do Cliente</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
