import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

type Valores = Record<string, string>;

interface Opcoes<T extends Valores> {
  /** Valores aceitos por chave: um endereço antigo ou digitado à mão cai no padrão. */
  validos?: { [K in keyof T]?: readonly string[] };
  /** Falso enquanto a mesma tela mostra outra coisa (ex.: a página de um item): a URL não é tocada. */
  ativo?: boolean;
}

/** E-mail, telefone, CPF e CNPJ digitados na busca não vão para o endereço nem para o histórico. */
const pareceDadoPessoal = (v: string) => v.includes("@") || v.replace(/[\s.\-/()+]/g, "").search(/\d{5}/) >= 0;

function ler<T extends Valores>(params: URLSearchParams, padrao: T, validos: Opcoes<T>["validos"]): T {
  const lido: Valores = { ...padrao };
  for (const chave of Object.keys(padrao)) {
    const v = params.get(chave);
    if (v !== null && (validos?.[chave]?.includes(v) ?? true)) lido[chave] = v;
  }
  return lido as T;
}

/**
 * Filtros de uma lista guardados no endereço: abrir um item e voltar, recarregar ou mandar o link
 * traz a tela como estava. O que está no padrão não aparece na URL, e os outros params ficam.
 */
export function useFiltrosNaUrl<T extends Valores>(padraoInicial: T, { validos, ativo = true }: Opcoes<T> = {}) {
  const [params, setParams] = useSearchParams();
  const [padrao] = useState(padraoInicial);
  const [valores, setValores] = useState<T>(() => ler(params, padrao, validos));

  useEffect(() => {
    if (!ativo) return;
    const novo = new URLSearchParams(params);
    for (const [chave, v] of Object.entries(valores)) {
      if (v === padrao[chave] || (chave === "q" && pareceDadoPessoal(v))) novo.delete(chave);
      else novo.set(chave, v);
    }
    if (novo.toString() !== params.toString()) setParams(novo, { replace: true });
  }, [ativo, valores, padrao, params, setParams]);

  const mudar = useCallback((parte: Partial<T>) => setValores((atual) => ({ ...atual, ...parte })), []);
  return [valores, mudar] as const;
}
