import { trackCta } from "../analytics";
import { Reveal } from "../components/Reveal";
import { IncluidoEmTodos, PlanCards } from "../components/PlanCards";
import { InicioAssistidoSection } from "../components/InicioAssistidoSection";
import { HeroBackdrop } from "../components/hero/HeroBackdrop";
import { WHATSAPP_COMERCIAL_URL } from "../lib/contato";
import { usePageMeta } from "../lib/seo";

/**
 * Página de planos.
 *
 * Não lê mais o catálogo do Supabase. A leitura custava um estado de
 * carregamento visível em toda visita para buscar três linhas que mudam uma vez
 * por semestre, e travava a página inteira quando a rede ia mal. Os valores
 * vivem em `lib/planos.ts`, conferidos contra o banco (ver comentário lá).
 *
 * Enterprise saiu: a v3 tem três faixas, e "sob consulta" numa quarta coluna
 * sugeria que existe um degrau escondido de funcionalidade, o que contradiz o
 * ADR 0026. Ciclo anual também saiu, porque a v3 registra anual como N/A.
 */

const PERGUNTAS = [
  {
    q: "O que conta como ativo?",
    a: "Projeto ou obra em andamento, e lead aberto no funil. Concluído, cancelado, ganho ou perdido não ocupa faixa, então o número que importa é quantos você toca ao mesmo tempo.",
  },
  {
    q: "E se eu passar da faixa?",
    a: "A gente avisa antes de virar problema e você sobe de plano quando fizer sentido. Não cortamos acesso nem cobramos excedente sem falar com você.",
  },
  {
    q: "Preciso pagar por usuário?",
    a: "Não. O preço é da empresa inteira. Coloque o escritório todo, estagiário e sócio, sem mudar a conta.",
  },
  {
    q: "O que é um crédito de IA?",
    a: "A medida de uso dos agentes. Uma pergunta simples gasta pouco; ler um PDF ou montar uma proposta gasta mais. A conta mostra o saldo do mês, e a cota renova todo mês. Acabou antes? Compre um pacote avulso a qualquer momento.",
  },
];

export function Planos() {
  usePageMeta({
    titulo: "Preço do software de gestão para engenharia | Pilar",
    descricao:
      "Planos da Pilar a partir de R$ 299 por mês, por escritório e sem cobrança por usuário. Essencial, Profissional e Escala. A plataforma inteira em todos eles.",
    caminho: "/planos",
  });

  return (
    <>
      <section className="relative isolate overflow-hidden px-5 pb-16 pt-24 md:px-10 md:pb-24 md:pt-32">
        <HeroBackdrop />

        <div className="relative z-10 mx-auto max-w-6xl">
          <Reveal variant="up" className="mb-12 max-w-2xl">
            <p className="mb-4 text-[58px] font-medium leading-[1.06] tracking-[-0.035em] text-ink max-[1100px]:text-[44px] max-[850px]:text-[32px] max-[420px]:text-[27px]">
              Um preço por escritório. <span className="italic text-ink/45">Sem contar cabeças.</span>
            </p>
            {/* Sem "voltar para a home": o logo do header já leva ao início, como em
                toda página. O H1 (frase da busca) abre o parágrafo de apoio. */}
            <div className="text-[15px] leading-relaxed text-ink-soft">
              <h1 className="inline font-normal">Preço do software de gestão para engenharia e arquitetura.</h1> Todo
              plano tem a plataforma inteira. O que muda é quantos projetos, obras e leads você toca ao mesmo tempo e
              quanto de IA usa no mês. Cartão, PIX ou boleto, sem fidelidade.
            </div>
          </Reveal>

          <div className="mb-6">
            <PlanCards contexto="planos" />
          </div>

          <Reveal variant="up" delay={0.1}>
            <IncluidoEmTodos />
          </Reveal>

          <p className="mt-4 text-[12.5px] text-ink-muted">
            Prefere sem formatação?{" "}
            <a href="/pricing.md" className="text-ink underline underline-offset-2 hover:text-ink/70">
              Planos e preços em texto simples
            </a>
            .
          </p>
        </div>
      </section>

      <InicioAssistidoSection contexto="implantacao_planos" />

      <section className="bg-paper px-5 pb-20 md:px-10 md:pb-28">
        <div className="mx-auto max-w-3xl">
          <Reveal variant="up" className="mb-8">
            <h2 className="text-[32px] font-medium leading-[1.1] tracking-[-0.035em] text-ink max-[850px]:text-[25px]">
              Antes de assinar
            </h2>
          </Reveal>

          <div className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {PERGUNTAS.map((p, i) => (
              <Reveal key={p.q} variant="up" delay={i * 0.06}>
                <h3 className="mb-1.5 text-[14.5px] font-medium text-ink">{p.q}</h3>
                <p className="text-[13px] leading-relaxed text-ink-muted">{p.a}</p>
              </Reveal>
            ))}
          </div>

          <Reveal variant="fade" delay={0.2} className="mt-10">
            <a
              href={WHATSAPP_COMERCIAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackCta("contato_comercial", "planos")}
              className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-white transition-colors hover:bg-ink/90"
            >
              Ainda com dúvida? Fale com a gente
            </a>
          </Reveal>
        </div>
      </section>
    </>
  );
}
