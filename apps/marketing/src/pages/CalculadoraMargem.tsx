import { useState } from "react";
import { FERRAMENTAS_POR_SLUG, lerValorMonetario } from "../lib/ferramentas";
import { usePageMeta } from "../lib/seo";
import { Hero, NoPilar } from "./Ferramentas";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const porcentagem = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 });

export function CalculadoraMargem() {
  const ferramenta = FERRAMENTAS_POR_SLUG["calculadora-de-margem-de-obra"];
  usePageMeta({
    titulo: `${ferramenta.tituloSeo} | Pilar`,
    descricao: ferramenta.descricao,
    caminho: `/ferramentas/${ferramenta.slug}`,
  });
  const [receita, setReceita] = useState("");
  const [custo, setCusto] = useState("");
  const receitaEmCentavos = lerValorMonetario(receita);
  const custoEmCentavos = lerValorMonetario(custo);
  const resultado = receitaEmCentavos === null || custoEmCentavos === null ? null : receitaEmCentavos - custoEmCentavos;
  const margem = resultado === null || !receitaEmCentavos ? null : resultado / receitaEmCentavos;
  const invalido = (receita.trim() && receitaEmCentavos === null) || (custo.trim() && custoEmCentavos === null);

  return (
    <>
      <Hero
        h1={ferramenta.h1}
        lede="Informe a receita e os custos da mesma obra e do mesmo período. Veja quanto sobrou em reais e qual percentual da receita isso representa."
      />
      <section className="bg-paper px-5 pb-16 md:px-10">
        <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2">
          <div className="space-y-4 rounded-[20px] border border-paper-border p-6">
            <label className="block text-sm font-medium text-ink">
              Receita da obra (R$)
              <input
                type="text"
                inputMode="decimal"
                value={receita}
                onChange={(event) => setReceita(event.target.value)}
                placeholder="Ex.: 150.000,00"
                className="mt-2 block w-full rounded-lg border border-paper-border bg-paper px-3 py-2"
              />
            </label>
            <label className="block text-sm font-medium text-ink">
              Custos da obra (R$)
              <input
                type="text"
                inputMode="decimal"
                value={custo}
                onChange={(event) => setCusto(event.target.value)}
                placeholder="Ex.: 120.000,00"
                className="mt-2 block w-full rounded-lg border border-paper-border bg-paper px-3 py-2"
              />
            </label>
            <p className="text-sm text-ink-muted">
              Se você cobra por administração, use a sua remuneração e os custos de prestar esse serviço.
            </p>
          </div>
          <div aria-live="polite" className="rounded-[20px] bg-card-brand-soft p-6 text-ink">
            <h2 className="mb-3 text-lg font-medium">Resultado da obra</h2>
            {resultado === null ? (
              <p className="text-sm">
                {invalido
                  ? "Informe valores válidos em reais, maiores ou iguais a zero."
                  : "Preencha os dois valores para calcular."}
              </p>
            ) : (
              <dl className="space-y-3">
                <div>
                  <dt className="text-sm">Resultado (receita menos custos)</dt>
                  <dd className="text-2xl font-medium">{moeda.format(resultado / 100)}</dd>
                </div>
                <div>
                  <dt className="text-sm">Margem sobre a receita</dt>
                  <dd className="text-xl font-medium">
                    {margem === null ? "Indefinida com receita zero" : porcentagem.format(margem)}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      </section>
      <NoPilar
        titulo="Acompanhe a margem durante a obra"
        texto="Organize receitas, despesas e a prestação de contas da obra na Pilar."
        local="calculadora_margem"
        para="/controle-de-margem-de-obra"
        rotulo="Ver controle de margem de obra"
      />
    </>
  );
}
