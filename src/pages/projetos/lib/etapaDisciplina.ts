export interface DisciplinaNaEtapa {
  id: string;
  nome: string;
  ordem_etapa: number | null;
}

const etapasEmUso = (lista: DisciplinaNaEtapa[]) =>
  Array.from(new Set(lista.flatMap((d) => (d.ordem_etapa === null ? [] : [d.ordem_etapa])))).sort((a, b) => a - b);

const nomes = (lista: DisciplinaNaEtapa[], ordem: number | undefined) =>
  ordem === undefined ? [] : lista.filter((d) => d.ordem_etapa === ordem).map((d) => d.nome);

/** Etapas que a disciplina pode ocupar: as do projeto, mais uma nova no fim. */
export function opcoesDeEtapa(lista: DisciplinaNaEtapa[], id: string) {
  const outras = lista.filter((d) => d.id !== id);
  const emUso = etapasEmUso(lista);
  const opcoes = emUso.map((ordem) => {
    const junto = nomes(outras, ordem);
    return { ordem, rotulo: junto.length ? `Etapa ${ordem} · junto com ${junto.join(", ")}` : `Etapa ${ordem}` };
  });
  const ultima = emUso.at(-1) ?? 0;
  // Sozinha na última etapa, "nova no fim" só criaria um buraco na numeração.
  const jaEstaSozinhaNoFim = lista.find((d) => d.id === id)?.ordem_etapa === ultima && !nomes(outras, ultima).length;
  if (!jaEstaSozinhaNoFim) opcoes.push({ ordem: ultima + 1, rotulo: `Nova etapa no fim (${ultima + 1})` });
  return opcoes;
}

/** Mesma regra da lista do projeto: depende da etapa anterior existente e libera a seguinte. */
export function vizinhasNoFluxo(lista: DisciplinaNaEtapa[], id: string) {
  const ordem = lista.find((d) => d.id === id)?.ordem_etapa;
  if (ordem === null || ordem === undefined) return { dependeDe: [], libera: [] };
  const emUso = etapasEmUso(lista);
  const i = emUso.indexOf(ordem);
  return { dependeDe: nomes(lista, emUso[i - 1]), libera: nomes(lista, emUso[i + 1]) };
}
