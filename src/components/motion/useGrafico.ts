import { useEffect, useMemo, useRef } from "react";
import type { AnimationTiming } from "recharts/types/util/types";
import { reduzMovimento } from "@/components/motion/useRouteEnter";

const DURACAO = 380;
// O recharts aceita a curva por extenso, mas o tipo dele só lista os nomes prontos.
const CURVA = "cubic-bezier(0.22, 1, 0.36, 1)" as AnimationTiming;

/** Gráficos que a pessoa já viu se desenhar desde que abriu o app. */
const vistos = new Set<string>();

/**
 * O movimento de todo gráfico recharts (regra 42 do MOVIMENTO.md). Ele se desenha uma vez;
 * nas visitas seguintes já chega pronto. Quando o dado muda (filtro, período), a forma vai
 * do valor antigo ao novo. Sem isto, a biblioteca leva 1,5 s, repete a cada visita e ignora
 * quem pede movimento reduzido.
 *
 *   const { serie, dica } = useGrafico("curva-s", pontos);
 *   <Line {...serie} dataKey="..." />   // também Bar, Area e Pie
 *   <Tooltip {...dica} />
 *
 * `id` é único por gráfico; `dados` é o mesmo que vai para o `data` dele.
 */
export function useGrafico(id: string, dados: readonly unknown[]) {
  const vazio = dados.length === 0;
  // Pelo conteúdo: uma lista recriada com os mesmos valores não é mudança.
  const conteudo = useMemo(() => JSON.stringify(dados), [dados]);
  const visita = useRef({ id: "", estreia: false, chegou: "", mudou: false });
  if (visita.current.id !== id) visita.current = { id, estreia: !vistos.has(id), chegou: "", mudou: false };
  if (!vazio && !visita.current.chegou) visita.current.chegou = conteudo;
  if (visita.current.chegou && visita.current.chegou !== conteudo) visita.current.mudou = true;

  useEffect(() => {
    if (!vazio) vistos.add(id);
  }, [id, vazio]);

  const parado = reduzMovimento();
  return {
    serie: {
      isAnimationActive: !parado && (visita.current.estreia || visita.current.mudou),
      animationBegin: 0,
      animationDuration: DURACAO,
      animationEasing: CURVA,
    },
    /** A caixa de valores acompanha o dedo ou o mouse, sem ficar para trás. */
    dica: { isAnimationActive: !parado, animationDuration: 120, animationEasing: CURVA },
  };
}
