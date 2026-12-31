/** O que a pessoa quer com o arquivo: usar as telas do app (importar, lançar, anexar) ou uma resposta do agente. */
import { normalizarCelula } from "@/lib/planilha";

const USAR =
  /\b(import(a|ar|e|em)|cadastr(a|ar|e|em)|lanc(a|ar)|lance|anex(a|ar|e)|junt(a|ar|e)|registr(a|ar|e)|adicion(a|ar|e)|inser(e|ir)|inclu(i|ir|a)|cri(a|ar|e)|mont(a|ar|e)|salv(a|ar|e)|guard(a|ar|e)|conciliar?)\b/;
/** Com "?", o verbo só é pedido quando dirigido ao agente: "o prazo inclui feriado?" é pergunta. */
const PEDE_AO_AGENTE = /\b(pode|podes|poderia|consegue|da (para|pra)|posso)\b/;
/** "Cria um resumo" não cadastra nada. */
const TEXTO_NOVO = /\b(resumo|tabela|lista|comparacao|analise|comparativo)\b/;
/** A pergunta que a própria tela responde, com as opções. */
const O_QUE_DA = /\bo que (da|posso|podemos|da pra|eu faco|faco|fazer|voce (faz|consegue))\b.*(fazer|isso|arquivo|com)/;
const PERGUNTAR =
  /\?|\b(qual|quais|quanto|quantos|quanta|quantas|quando|quem|onde|como|por ?que|o que|resum\w*|expli\w+|soma\w*|some|calcul\w+|compar\w+|list(a|e|ar)|mostr(a|e|ar)|analis(a|e|ar)|confir(a|ir)|confere|verifi\w+|procur(a|e|ar)|ach(a|e|ar)|encontr(a|e|ar)|traduz\w*|diz|diga|fal(a|e)|le(ia)?|tem|existe|ha)\b/;
const PALAVRAS_DE_PISTA = 6;

function pedeUso(t: string): boolean {
  const verbo = USAR.exec(t);
  if (!verbo || (/^(cri|mont)/.test(verbo[0]) && TEXTO_NOVO.test(t))) return false;
  return !t.includes("?") || verbo.index === 0 || PEDE_AO_AGENTE.test(t);
}

/** "Importa isso", "é do almoço com o cliente" e envio sem texto seguem para as opções da tela. */
export function ehPergunta(texto: string): boolean {
  const t = normalizarCelula(texto);
  if (!t || O_QUE_DA.test(t) || pedeUso(t)) return false;
  // Sem cara de pergunta e curto: é pista do que o arquivo é ("extrato do banco").
  return PERGUNTAR.test(t) || t.split(/\s+/).length > PALAVRAS_DE_PISTA;
}

/** "Agora importa essa planilha": o arquivo já está na conversa, não precisa mandar outra vez. */
export const pedeParaUsarOArquivo = (texto: string) =>
  /\b(import(a|ar|e)|anex(a|ar|e))\b/.test(normalizarCelula(texto));
