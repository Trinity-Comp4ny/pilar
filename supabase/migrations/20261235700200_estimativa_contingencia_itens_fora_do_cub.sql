-- Estimativa de obra (SPEC 136/137): mapeamento completo da obra, preço só com fonte.
--
--   1. Faixa padrão de 12% para 18%: o Sienge cita erro de 10 a 20% no orçamento paramétrico
--      (research/aec/orcamento-de-obra-metodo-e-lacunas.md).
--   2. Sem reserva para imprevistos: a estimativa é o orçamento da obra, não a reserva financeira do cliente.
--   3. Itens sem preço em tabela passam a "a definir": ficam na lista, no cronograma e no desembolso, e a
--      empresa digita o valor. Elevador, área gourmet, muro de arrimo (terraplenagem já era), urbanização externa,
--      ligações de água, energia e esgoto, e legalização. Antes tinham valor deduzido pela Pilar, sem fonte.

UPDATE public.estimativa_parametros p
SET parametros =
      jsonb_set(
        (p.parametros - 'contingencia_pct') || (v.novo - 'adicionais'),
        '{adicionais}',
        (p.parametros -> 'adicionais') || (v.novo -> 'adicionais')
      )
FROM (SELECT $json$
{
  "faixa_padrao": 18,
  "adicionais": {
    "elevador": { "rotulo": "Elevador", "tipo": "a_definir", "unidade": "un", "nota": "sem preço em tabela: informe o valor do fornecedor", "fase": "adic", "servicos": ["Execução"] },
    "gourmet": { "rotulo": "Área gourmet", "tipo": "a_definir", "unidade": "conjunto", "nota": "sem preço em tabela: informe o valor do conjunto", "fase": "adic", "servicos": ["Execução"] },
    "arrimo": { "rotulo": "Muro de arrimo", "tipo": "a_definir", "unidade": "m²", "nota": "sem preço em tabela: informe o valor por m² de parede", "fase": "fund", "servicos": ["Muro de arrimo e drenagem"] },
    "urbanizacao": { "rotulo": "Urbanização externa (muros, portão, calçadas)", "tipo": "a_definir", "unidade": "un", "nota": "fora do CUB; sem preço em tabela", "fase": "acab", "servicos": ["Muros e fechamento", "Portão", "Calçadas e acessos"] },
    "ligacoes": { "rotulo": "Ligações de água, energia e esgoto", "tipo": "a_definir", "unidade": "un", "nota": "fora do CUB; valor das concessionárias", "fase": "prel", "servicos": ["Ligação definitiva de água", "Entrada de energia", "Esgoto e cisterna"] },
    "legalizacao": { "rotulo": "Legalização (INSS da obra, habite-se)", "tipo": "a_definir", "unidade": "un", "nota": "fora do CUB; além de projetos, taxas e ART", "fase": "ent", "servicos": ["INSS e regularização da obra", "Habite-se e averbação"] }
  }
}
$json$::jsonb AS novo) v
WHERE p.id = 'default';

-- Um ajuste antigo da marcenaria na empresa foi feito sobre os valores anteriores: sai, e vale a nova referência.
UPDATE public.estimativa_ajustes_empresa
SET adicionais = adicionais - 'marcenaria'
WHERE adicionais ? 'marcenaria';
