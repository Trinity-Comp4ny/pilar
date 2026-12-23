import { Check, X } from "lucide-react";
import { COMPARATIVOS_POR_SLUG, type ComparativoSlug } from "../lib/comparativos";
import { COMPARATIVOS_NAV } from "../lib/navegacao";
import { useJsonLd, usePageMeta } from "../lib/seo";
import { CTASection } from "../components/CTASection";
import { HeroBackdrop } from "../components/hero/HeroBackdrop";
import { Reveal } from "../components/Reveal";

import { BotoesCta } from "../components/BotoesCta";
import { Link } from "react-router-dom";

/**
 * Página "Pilar vs X". Mesmo esqueleto das páginas de módulo (hero com a
 * paisagem, FAQ antes do fecho, mesma CTASection final), com uma tabela de
 * comparação no lugar dos grupos de funcionalidade: aqui o visitante já sabe
 * o que usa hoje, quer ver a diferença lado a lado.
 */
export function ComparativoPage({ slug }: { slug: ComparativoSlug }) {
  const c = COMPARATIVOS_POR_SLUG[slug];
  const comparacaoDireta = c.comparacaoDireta;

  usePageMeta({
    titulo: `${c.seo.titulo} | Pilar`,
    descricao: c.seo.descricao,
    caminho: `/vs/${slug}`,
  });

  useJsonLd({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: c.faq.map((f) => ({
      "@type": "Question",
      name: f.pergunta,
      acceptedAnswer: { "@type": "Answer", text: f.resposta },
    })),
  });

  return (
    <>
      <section className="relative isolate overflow-hidden px-5 pb-14 pt-24 md:px-10 md:pb-20 md:pt-32">
        <HeroBackdrop />
        <div className="relative z-10 mx-auto max-w-6xl">
          <Reveal variant="up" className="max-w-3xl">
            <p className="mb-5 text-[52px] font-medium leading-[1.08] tracking-[-0.035em] text-ink max-[1100px]:text-[40px] max-[850px]:text-[30px] max-[420px]:text-[25px]">
              {c.headline} <span className="italic text-ink/55">{c.headlineFim}</span>
            </p>
            {/* O H1 (frase da busca) abre o parágrafo de apoio, como na home e nos
                módulos, em vez de uma etiqueta em caixa-alta acima da headline. */}
            <div className="mb-8 max-w-xl text-[15px] leading-relaxed text-ink-soft md:text-[16px]">
              <h1 className="inline font-normal">{c.seo.h1}.</h1> {c.lede}
            </div>

            <BotoesCta local={`vs_${slug}`} demoPrimeiro />
          </Reveal>
        </div>
      </section>

      <section className="bg-paper px-5 py-16 md:px-10 md:py-24">
        <div className="mx-auto max-w-5xl">
          <Reveal variant="up" className="mb-10 max-w-2xl">
            <h2 className="text-[36px] font-medium leading-[1.08] tracking-[-0.035em] text-ink max-[1100px]:text-[30px] max-[850px]:text-[25px]">
              {comparacaoDireta ? "Compare os recursos lado a lado" : "Lado a lado"}
            </h2>
          </Reveal>

          <Reveal variant="up" delay={0.08}>
            <div className="overflow-hidden rounded-2xl border border-paper-border/80">
              <div className="grid grid-cols-[1.3fr_1fr_1fr] bg-paper-alt text-[11px] font-medium uppercase tracking-widest text-ink-muted">
                <div className="px-4 py-3 md:px-6">Critério</div>
                <div className="px-4 py-3 md:px-6">{c.adversario}</div>
                <div className="bg-card-brand-soft px-4 py-3 text-ink md:px-6">Pilar</div>
              </div>

              {c.linhas.map((l, i) => (
                <div
                  key={l.criterio}
                  className={`grid grid-cols-[1.3fr_1fr_1fr] ${i % 2 === 1 ? "bg-paper-alt/40" : ""}`}
                >
                  <div className="px-4 py-4 text-[13.5px] font-medium text-ink md:px-6">{l.criterio}</div>
                  <div className="flex items-start gap-2 px-4 py-4 text-[12.5px] leading-snug text-ink-muted md:px-6">
                    {!c.fonte && !comparacaoDireta && (
                      <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted/60" strokeWidth={2.2} />
                    )}
                    <span>{l.alternativa || "Não tem."}</span>
                  </div>
                  <div className="flex items-start gap-2 bg-card-brand-soft/50 px-4 py-4 text-[12.5px] leading-snug text-ink md:px-6">
                    {!c.fonte && !comparacaoDireta && (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-modulo-gestao-strong" strokeWidth={2.4} />
                    )}
                    <span>{l.pilar}</span>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
          {comparacaoDireta ? (
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">
              Informações sobre {c.adversario} consultadas em {comparacaoDireta.consultadoEm} nos sites oficiais:{" "}
              {comparacaoDireta.fontes.map((fonte, i) => (
                <span key={fonte.url}>
                  {i > 0 && "; "}
                  <a className="underline underline-offset-2" href={fonte.url} target="_blank" rel="noreferrer">
                    {fonte.rotulo}
                  </a>
                </span>
              ))}
              .
            </p>
          ) : c.fonte ? (
            <p className="mt-4 text-sm text-ink-muted">
              Informações sobre {c.adversario} consultadas em 10 de dezembro de 2026 no{" "}
              <a className="underline underline-offset-2" href={c.fonte} target="_blank" rel="noreferrer">
                site oficial
              </a>
              .
            </p>
          ) : null}
        </div>
      </section>

      <section className="bg-paper px-5 pb-16 md:px-10 md:pb-24">
        <div className="mx-auto max-w-5xl">
          <Reveal variant="up" className="mb-8 max-w-2xl">
            <h2 className="text-[32px] font-medium leading-[1.08] tracking-[-0.035em] text-ink max-[850px]:text-[25px]">
              Quando vale{" "}
              <span className="italic text-ink/55">{comparacaoDireta ? "avaliar o encaixe" : "a pena migrar"}</span>
            </h2>
          </Reveal>

          {comparacaoDireta ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[comparacaoDireta.escolhaPilar, comparacaoDireta.escolhaAlternativa].map((item) => (
                <article key={item.titulo} className="h-full rounded-2xl bg-card-brand-soft p-6">
                  <h3 className="mb-3 text-base font-medium text-ink">{item.titulo}</h3>
                  <p className="text-[13.5px] leading-relaxed text-ink-soft">{item.texto}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {c.quandoMigrar.map((texto, i) => (
                <Reveal key={texto} variant="up" delay={i * 0.06}>
                  <div className="h-full rounded-2xl bg-card-brand-soft p-6">
                    <p className="text-[13.5px] leading-relaxed text-ink">{texto}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {comparacaoDireta?.mostrarPlanos && (
        <section className="bg-paper px-5 pb-16 md:px-10 md:pb-24">
          <div className="mx-auto max-w-5xl">
            <Reveal variant="up" className="mb-8 max-w-2xl">
              <h2 className="text-[32px] font-medium leading-[1.08] tracking-[-0.035em] text-ink max-[850px]:text-[25px]">
                Preços da Pilar por escritório
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                Os três planos incluem usuários ilimitados. Consulte os limites de capacidade e os detalhes na página de
                planos.
              </p>
            </Reveal>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                { nome: "Essencial", valor: "R$ 299" },
                { nome: "Profissional", valor: "R$ 499" },
                { nome: "Escala", valor: "R$ 899" },
              ].map((plano) => (
                <article key={plano.nome} className="rounded-2xl border border-paper-border/80 bg-card-brand-soft p-6">
                  <h3 className="mb-3 text-sm font-medium text-ink">{plano.nome}</h3>
                  <p className="text-3xl font-medium tracking-tight text-ink">{plano.valor}</p>
                  <p className="mt-1 text-sm text-ink-soft">por mês, por escritório</p>
                </article>
              ))}
            </div>
            <Link to="/planos" className="mt-5 inline-flex text-sm font-medium text-ink underline underline-offset-2">
              Ver limites e detalhes dos planos
            </Link>
          </div>
        </section>
      )}

      <section className="bg-paper px-5 pb-16 md:px-10 md:pb-24">
        <div className="mx-auto max-w-5xl">
          <Reveal variant="up" className="mb-8 max-w-2xl">
            <h2 className="text-[32px] font-medium leading-[1.08] tracking-[-0.035em] text-ink max-[850px]:text-[25px]">
              Perguntas frequentes
            </h2>
          </Reveal>

          <div className="grid gap-x-10 gap-y-7 sm:grid-cols-3">
            {c.faq.map((f, i) => (
              <Reveal key={f.pergunta} variant="up" delay={i * 0.06}>
                <h3 className="mb-1.5 text-[14.5px] font-medium text-ink">{f.pergunta}</h3>
                <p className="text-[13px] leading-relaxed text-ink-muted">{f.resposta}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* As comparações não ficam no menu nem no rodapé: sem esta lista, algumas não
          recebiam link de página nenhuma. */}
      <section className="bg-paper px-5 pb-16 md:px-10 md:pb-24">
        <nav aria-labelledby="outras-comparacoes" className="mx-auto max-w-5xl">
          <h2 id="outras-comparacoes" className="mb-5 text-[20px] font-medium tracking-[-0.02em] text-ink">
            Outras comparações
          </h2>
          <ul className="flex flex-wrap gap-2">
            {COMPARATIVOS_NAV.filter((outro) => outro.slug !== slug).map((outro) => (
              <li key={outro.slug}>
                <Link
                  to={`/vs/${outro.slug}`}
                  className="inline-flex rounded-control border border-paper-border bg-white px-3.5 py-2 text-[13.5px] text-ink-soft transition-colors hover:border-ink/30 hover:text-ink"
                >
                  {outro.adversario}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      <CTASection />
    </>
  );
}
