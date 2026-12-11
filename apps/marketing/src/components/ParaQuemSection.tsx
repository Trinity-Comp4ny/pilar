import { Link } from "react-router-dom";
import { ArrowRight, Building2, Check, HardHat, Ruler } from "lucide-react";
import { trackCta } from "../analytics";
import { Reveal } from "./Reveal";

/** Os três tipos de negócio. Cada item só cita o que já está no ar. */
const PUBLICOS = [
  {
    icone: Building2,
    titulo: "Escritórios de projeto",
    texto: "Engenharia multidisciplinar e arquitetura.",
    itens: [
      "Disciplinas, entregas e revisões com prazo",
      "Mudança de escopo registrada como aditivo",
      "Parcelas e contas de cada projeto",
    ],
    to: "/projetos",
  },
  {
    icone: HardHat,
    titulo: "Gestão e execução de obra",
    texto: "Gerenciadoras e obra por administração.",
    itens: [
      "Diário de obra com fotos, mesmo sem sinal",
      "Aportes, compras e comprovantes",
      "Prestação de contas para o cliente",
    ],
    to: "/gestao-de-obra",
  },
  {
    icone: Ruler,
    titulo: "Projeto e fabricação sob medida",
    texto: "Marcenaria, móveis planejados e marmoraria.",
    itens: ["Medição, projeto, produção e instalação", "Prazo e responsável por etapa", "Parcelas de cada pedido"],
    to: "/sob-medida",
  },
];

export function ParaQuemSection() {
  return (
    <section className="w-full bg-paper px-5 py-16 md:px-10 md:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal variant="up" className="mb-10 max-w-2xl">
          <h2 className="text-[52px] max-[1100px]:text-[42px] max-[850px]:text-[29px] max-[420px]:text-[25px] font-medium leading-[1.08] tracking-[-0.035em] text-ink">
            Para quem vende projeto <span className="block italic text-ink/70">e executa.</span>
          </h2>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-3">
          {PUBLICOS.map((p, i) => (
            <Reveal key={p.titulo} variant="up" delay={i * 0.08} className="h-full">
              <article className="group flex h-full flex-col rounded-[26px] p-7 transition-colors duration-300 hover:bg-frame">
                <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-card-brand-soft text-ink transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none">
                  <p.icone className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
                </span>
                <h3 className="text-[20px] font-medium tracking-tight text-ink">{p.titulo}</h3>
                <p className="mt-1.5 text-[14px] text-ink-soft">{p.texto}</p>
                <ul className="mt-5 flex flex-col gap-2.5 border-t border-paper-border/70 pt-5">
                  {p.itens.map((item) => (
                    <li key={item} className="flex gap-2.5 text-[14px] leading-snug text-ink-soft">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-6">
                  <Link
                    to={p.to}
                    onClick={() => trackCta("abrir_solucao", p.to)}
                    className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink underline-offset-4 hover:underline"
                  >
                    Ver como funciona
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
