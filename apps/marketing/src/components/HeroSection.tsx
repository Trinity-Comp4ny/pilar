import { Link } from "react-router-dom";
import { trackCta } from "../analytics";
import { HeroBackdrop } from "./hero/HeroBackdrop";

export function HeroSection() {
  return (
    <section className="relative isolate overflow-hidden px-5 pb-14 pt-28 md:px-10 md:pt-36">
      <HeroBackdrop />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="text-balance text-[clamp(2.5rem,5vw,4.5rem)] font-medium leading-[1.03] tracking-[-0.045em] text-ink">
            Gestão para quem entrega <span className="italic">projetos e obras.</span>
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-ink-soft md:text-lg">
            Organize propostas, coordene sua equipe e acompanhe prazos, custos e recebimentos de cada trabalho.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#demonstracao" onClick={() => trackCta("abrir_tour", "hero")} className="rounded-full bg-card-brand px-5 py-3 font-medium text-ink">Ver a Pilar em ação</a>
            <Link to="/planos" onClick={() => trackCta("ver_planos", "hero")} className="rounded-full border border-ink/20 px-5 py-3 font-medium text-ink">Ver planos</Link>
          </div>
        </div>
        <img src="/screens/projetos.png" alt="Carteira de projetos da Pilar"
          className="w-full rounded-[24px] border border-paper-border bg-frame shadow-xl" />
      </div>
    </section>
  );
}
