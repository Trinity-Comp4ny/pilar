import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  addDays,
  barPosition,
  computeDraggedDates,
  diffDays,
  formatWeekLabel,
  toIso,
  type GanttDragType,
  type ZoomLevel,
} from "@/lib/cronograma";

type DragKey = string | number;

interface DragState<K extends DragKey> {
  key: K;
  type: GanttDragType;
  startX: number;
  origStart: Date;
  origEnd: Date;
}

export interface DragOverride<K extends DragKey> {
  key: K;
  start: Date;
  end: Date;
  type: GanttDragType;
  snapping: boolean;
}

export interface ConstrainResult {
  start: Date;
  end: Date;
  snapping: boolean;
}

interface UseGanttDragOptions<K extends DragKey> {
  timelineStart: Date;
  timelineEnd: Date;
  zoom: ZoomLevel;
  /** Habilita o arraste (tipicamente `!!onDatesChange` ou `canEdit`). */
  enabled: boolean;
  timelineRef: RefObject<HTMLElement | null>;
  scrollRef: RefObject<HTMLElement | null>;
  /**
   * Restrição de negócio aplicada após o cálculo bruto das datas (ex.:
   * guarda-chuva que trava a barra dentro das datas do projeto). Retorna
   * `snapping: true` quando clampou, o que suprime o commit se
   * `skipCommitWhenSnapping` estiver ligado.
   */
  constrain?: (dates: { start: Date; end: Date; type: GanttDragType }) => ConstrainResult;
  /**
   * Persiste as novas datas ao soltar. `key` identifica a barra arrastada.
   * A barra fica onde foi solta até a promise terminar, então ela só deve
   * resolver depois que a tela já tiver os dados novos (aguarde a releitura),
   * senão a barra pisca na data antiga. Se gravar datas diferentes das soltas,
   * chame `exibir` para a barra ir direto para elas.
   */
  onCommit: (
    key: K,
    dates: { start: Date; end: Date },
    exibir: (dates: { start: Date; end: Date }) => void
  ) => Promise<void>;
  /** Não persiste quando a barra foi clampada pela restrição. Padrão: false. */
  skipCommitWhenSnapping?: boolean;
  /**
   * Chamado quando o arraste é descartado por causa do `skipCommitWhenSnapping`
   * (a barra só ficou dentro dos limites por causa do clamp). Sem isto, o
   * usuário solta o arraste e nada acontece, sem explicação.
   */
  onBlockedCommit?: (key: K) => void;
}

/**
 * Motor de arraste do Gantt, compartilhado pelos cronogramas (projeto, todos os
 * projetos, obra). Encapsula os refs de drag, os listeners de mouse/touch/Escape,
 * o snap de borda, a linha-guia e o commit. Cada barra é identificada por uma
 * `key` opaca (índice, id, ou `"kind:id"` no cronograma hierárquico da obra) e as
 * datas-base entram por parâmetro, então o hook não depende do formato das linhas.
 * O JSX de cada tela fica por fora; só a mecânica (a parte sutil e duplicada) mora
 * aqui. Ver ADR 0020 / SPEC 041.
 */
export function useGanttDrag<K extends DragKey = DragKey>({
  timelineStart,
  timelineEnd,
  zoom,
  enabled,
  timelineRef,
  scrollRef,
  constrain,
  onCommit,
  skipCommitWhenSnapping = false,
  onBlockedCommit,
}: UseGanttDragOptions<K>) {
  const dragRef = useRef<DragState<K> | null>(null);
  const [override, setOverride] = useState<DragOverride<K> | null>(null);
  const [guideX, setGuideX] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // Marca que a barra realmente mudou de data no arraste, pra o clique de soltar
  // não disparar a navegação/edição logo em seguida.
  const draggedRef = useRef(false);
  // Datas já soltas e ainda sendo salvas, por barra.
  const [pendentes, setPendentes] = useState<ReadonlyMap<K, { start: Date; end: Date }>>(() => new Map());
  const pendentesRef = useRef(pendentes);
  pendentesRef.current = pendentes;
  // Último arraste salvo de cada barra: um salvamento antigo não apaga o mais novo.
  const versaoRef = useRef(new Map<K, number>());

  // Refs espelham props/estado mutáveis para os listeners não re-assinarem a cada render.
  const zoomRef = useRef(zoom);
  const overrideRef = useRef(override);
  const constrainRef = useRef(constrain);
  const onCommitRef = useRef(onCommit);
  const onBlockedCommitRef = useRef(onBlockedCommit);
  zoomRef.current = zoom;
  overrideRef.current = override;
  constrainRef.current = constrain;
  onCommitRef.current = onCommit;
  onBlockedCommitRef.current = onBlockedCommit;

  const pxPerDay = useCallback((): number => {
    if (!timelineRef.current) return 1;
    const totalDays = diffDays(timelineStart, timelineEnd);
    return totalDays > 0 ? timelineRef.current.offsetWidth / totalDays : 1;
  }, [timelineStart, timelineEnd, timelineRef]);

  const startDrag = useCallback(
    (clientX: number, key: K, type: GanttDragType, base: { start: Date; end: Date } | null) => {
      if (!enabled || !base) return;
      // Arrastar de novo antes de terminar de salvar parte de onde a barra está na tela.
      const atual = pendentesRef.current.get(key) ?? base;
      draggedRef.current = false;
      dragRef.current = {
        key,
        type,
        startX: clientX,
        origStart: new Date(atual.start),
        origEnd: new Date(atual.end),
      };
    },
    [enabled]
  );

  useEffect(() => {
    const reset = () => {
      dragRef.current = null;
      setOverride(null);
      setGuideX(null);
    };

    const apply = (clientX: number) => {
      const drag = dragRef.current;
      if (!drag) return;

      const deltaDays = Math.round((clientX - drag.startX) / pxPerDay());
      let { start, end } = computeDraggedDates(drag.origStart, drag.origEnd, deltaDays, drag.type, zoomRef.current);

      let snapping = false;
      const c = constrainRef.current;
      if (c) {
        const r = c({ start, end, type: drag.type });
        start = r.start;
        end = r.end;
        snapping = r.snapping;
      }

      if (toIso(start) !== toIso(drag.origStart) || toIso(end) !== toIso(drag.origEnd)) {
        draggedRef.current = true;
      }
      setOverride({ key: drag.key, start, end, type: drag.type, snapping });
    };

    const trackGuide = (clientX: number) => {
      if (timelineRef.current && scrollRef.current) {
        const rect = timelineRef.current.getBoundingClientRect();
        setGuideX(Math.max(0, clientX - rect.left + scrollRef.current.scrollLeft));
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      trackGuide(e.clientX);
      apply(e.clientX);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!dragRef.current) return;
      e.preventDefault();
      const touch = e.touches[0];
      trackGuide(touch.clientX);
      apply(touch.clientX);
    };

    const commit = async () => {
      const drag = dragRef.current;
      const ov = overrideRef.current;
      const wasSnapping = ov?.snapping ?? false;
      reset();

      if (!drag || !ov) return;
      if (skipCommitWhenSnapping && wasSnapping) {
        onBlockedCommitRef.current?.(drag.key);
        return;
      }
      if (toIso(ov.start) === toIso(drag.origStart) && toIso(ov.end) === toIso(drag.origEnd)) return;

      const versao = (versaoRef.current.get(ov.key) ?? 0) + 1;
      versaoRef.current.set(ov.key, versao);
      const exibir = (dates: { start: Date; end: Date } | null) => {
        if (versaoRef.current.get(ov.key) !== versao) return;
        setPendentes((anteriores) => {
          const proximas = new Map(anteriores);
          if (dates) proximas.set(ov.key, dates);
          else proximas.delete(ov.key);
          return proximas;
        });
      };

      exibir({ start: ov.start, end: ov.end });
      setIsSaving(true);
      try {
        await onCommitRef.current(ov.key, { start: ov.start, end: ov.end }, exibir);
      } finally {
        exibir(null);
        setIsSaving(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dragRef.current) reset();
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", commit);
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", commit);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", commit);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", commit);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pxPerDay, skipCommitWhenSnapping, timelineRef, scrollRef]);

  /**
   * Geometria (%) de uma barra, com a sobreposição do arraste quando é a barra
   * sendo arrastada ou ainda salvando. `base` são as datas atuais; `null` quando a barra não tem
   * período (não renderiza).
   */
  const getBarGeometry = (key: K, base: { start: Date; end: Date } | null) => {
    const ov = override?.key === key ? override : pendentes.get(key);
    const start = ov ? ov.start : base?.start;
    const end = ov ? ov.end : base?.end;
    if (!start || !end) return null;
    const { leftPct, widthPct } = barPosition(start, end, timelineStart, timelineEnd);
    return { leftPct, widthPct, start, end };
  };

  /** Data sob o cursor durante o arraste, curta (dd/mm). */
  const guideDateLabel = (): string => {
    if (guideX === null || !timelineRef.current) return "";
    const totalWidth = timelineRef.current.offsetWidth;
    if (totalWidth <= 0) return "";
    const totalDays = diffDays(timelineStart, timelineEnd);
    const dayOffset = Math.round((guideX / totalWidth) * totalDays);
    return formatWeekLabel(addDays(timelineStart, Math.max(0, Math.min(totalDays, dayOffset))));
  };

  /**
   * Deve suprimir o clique que acontece ao soltar o arraste? Consome a flag (a
   * reseta), pra o próximo clique real passar.
   */
  const shouldSuppressClick = (): boolean => {
    if (dragRef.current || draggedRef.current) {
      draggedRef.current = false;
      return true;
    }
    return false;
  };

  return {
    override,
    guideX,
    isSaving,
    isDragging: dragRef.current !== null || override !== null,
    startDrag,
    getBarGeometry,
    guideDateLabel,
    shouldSuppressClick,
  };
}
