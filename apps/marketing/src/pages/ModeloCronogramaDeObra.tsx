import { Link } from "react-router-dom";
import { CTASection } from "../components/CTASection";
import { ModeloParaBaixar } from "../components/ModeloParaBaixar";
import { FERRAMENTAS_POR_SLUG } from "../lib/ferramentas";
import { usePageMeta } from "../lib/seo";
import { Faq, Hero, NoPilar } from "./Ferramentas";

/** Arquivos gerados por `scripts/modelo-cronograma-de-obra.py`. */
const ARQUIVO = "/modelos/modelo-cronograma-de-obra";
const FORMATOS = [
  { extensao: "xlsx", rotulo: "Baixar em Excel" },
  { extensao: "pdf", rotulo: "Baixar em PDF" },
];

export function ModeloCronogramaDeObra() {
  const f = FERRAMENTAS_POR_SLUG["modelo-de-cronograma-de-obra"];
  usePageMeta({ titulo: `${f.tituloSeo} | Pilar`, descricao: f.descricao, caminho: `/ferramentas/${f.slug}` });

  return (
    <>
      <Hero
        h1={f.h1}
        lede="Escreva a semana em que cada etapa começa e quanto ela dura: a barra se pinta sozinha. Vem preenchido com o exemplo de uma casa, em 24 semanas. Sem cadastro."
      />

      <ModeloParaBaixar
        arquivo={ARQUIVO}
        formatos={FORMATOS}
        evento="modelo_cronograma"
        local={f.slug}
        previa={{
          alt: "Prévia do modelo de cronograma de obra: dez etapas de uma casa, dos serviços preliminares à entrega, em barras ao longo de 24 semanas.",
          largura: 2246,
          altura: 1200,
        }}
      >
        <h2 className="mb-3 text-[18px] font-medium text-ink">Como preencher</h2>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-[14px] leading-relaxed text-ink-soft marker:text-ink-muted">
          <li>Troque as etapas do exemplo pelas da sua obra.</li>
          <li>Dê um responsável a cada etapa.</li>
          <li>Escreva a semana de início e a duração em semanas.</li>
          <li>Confira o que acontece ao mesmo tempo: é onde falta gente.</li>
          <li>Revise toda semana com o que foi executado de verdade.</li>
        </ol>
        <p className="mt-5 text-[13px] leading-relaxed text-ink-muted">
          Para acompanhar o avanço, veja{" "}
          <Link to="/blog/medicao-de-obra" className="text-ink underline underline-offset-[3px]">
            como fazer a medição de obra
          </Link>
          .
        </p>
      </ModeloParaBaixar>

      <NoPilar
        titulo="O cronograma que anda junto com a obra."
        texto="Na Pilar, o cronograma da obra mostra o avanço físico a partir do que a equipe registra no canteiro, sem atualizar planilha à parte."
        local={f.slug}
        para="/funcionalidades/cronograma-de-obra"
        rotulo="Conhecer o cronograma de obra"
      />

      <Faq
        itens={[
          {
            pergunta: "O modelo funciona no Excel?",
            resposta:
              "Sim. A planilha usa formatação condicional para pintar as semanas de cada etapa a partir do início e da duração que você escreve.",
          },
          {
            pergunta: "Posso usar mais de 24 semanas?",
            resposta:
              "Pode. Insira colunas antes da última, continue a numeração no cabeçalho e confira se a formatação condicional cobre as novas colunas.",
          },
          {
            pergunta: "Quais etapas colocar no cronograma de uma casa?",
            resposta:
              "Serviços preliminares, fundações, estrutura, alvenaria, cobertura, instalações, revestimentos, esquadrias, pintura e entrega. Ajuste conforme o projeto e o sistema construtivo.",
          },
          {
            pergunta: "Os prazos do exemplo servem para a minha obra?",
            resposta:
              "Não. São hipotéticos, só para mostrar o preenchimento. O prazo real depende do porte, da equipe, do clima e da chegada dos materiais.",
          },
        ]}
      />
      <CTASection />
    </>
  );
}
