import { startOfWeek, toIso } from "@/lib/cronograma";
import type { NoArvore, NoInput, TarefaInput } from "./obraArvore";

export interface ItemSemana {
  chave: string;
  titulo: string;
  /** Onde fica na obra ("Execução › Banho 2"); vazio na própria fase. */
  local: string;
  /** Dia em que termina (ISO). */
  data: string;
  concluido: boolean;
  atrasado: boolean;
  /** Fim de fase: o marco da semana. */
  marco: boolean;
}

export interface GrupoSemana {
  chave: string;
  titulo: string;
  itens: ItemSemana[];
}

const diaMes = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");
const somar = (iso: string, dias: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + dias);
  return toIso(d);
};

/**
 * Cronograma lido no celular: o que termina em cada semana, com o atrasado na frente. Entram a tarefa
 * com prazo, o serviço com datas e sem tarefa, e o fim de cada fase. O que já foi concluído antes
 * desta semana só conta em `anteriores`.
 */
export function semanasDoCronograma<N extends NoInput, T extends TarefaInput & { titulo: string }>(
  fases: ReadonlyArray<NoArvore<N, T>>,
  soltas: ReadonlyArray<T>,
  hoje: Date = new Date()
): { grupos: GrupoSemana[]; anteriores: number; semData: number } {
  const hojeIso = toIso(hoje);
  const estaSemana = toIso(startOfWeek(hoje));
  const itens: ItemSemana[] = [];
  let semData = 0;

  const incluir = (item: Omit<ItemSemana, "atrasado" | "data">, data: string | null | undefined) => {
    if (!data) {
      semData += 1;
      return;
    }
    const dia = data.slice(0, 10);
    itens.push({ ...item, data: dia, atrasado: !item.concluido && dia < hojeIso });
  };
  const tarefa = (t: T, local: string) =>
    incluir(
      { chave: `t:${t.id}`, titulo: t.titulo, local, concluido: t.status === "concluida", marco: false },
      t.prazo
    );
  const visitar = (a: NoArvore<N, T>, pais: string[]) => {
    const marco = a.nivel === "fase";
    const folha = a.filhos.length === 0 && a.total === 0;
    // Fase sem data nenhuma não é pendência de data: o que falta está nos itens dela.
    if (marco ? a.periodo : folha) {
      incluir(
        {
          chave: `n:${a.no.id}`,
          titulo: marco ? `Fim de ${a.no.nome}` : a.no.nome,
          local: pais.join(" › "),
          concluido: a.total > 0 && a.concluidas === a.total,
          marco,
        },
        a.periodo?.fim
      );
    }
    const caminho = [...pais, a.no.nome];
    a.filhos.forEach((f) => visitar(f, caminho));
    a.tarefas.forEach((t) => tarefa(t, caminho.join(" › ")));
  };
  fases.forEach((f) => visitar(f, []));
  soltas.forEach((t) => tarefa(t, ""));

  itens.sort((a, b) => a.data.localeCompare(b.data) || Number(a.marco) - Number(b.marco));
  const grupos = new Map<string, GrupoSemana>();
  let anteriores = 0;
  for (const item of itens) {
    const semana = toIso(startOfWeek(new Date(`${item.data}T00:00:00`)));
    if (item.concluido && semana < estaSemana) {
      anteriores += 1;
      continue;
    }
    const chave = item.atrasado ? "atrasado" : semana;
    if (!grupos.has(chave)) {
      const titulo = item.atrasado
        ? "Atrasado"
        : semana === estaSemana
          ? "Esta semana"
          : semana === somar(estaSemana, 7)
            ? "Próxima semana"
            : `${diaMes(semana)} a ${diaMes(somar(semana, 6))}`;
      grupos.set(chave, { chave, titulo, itens: [] });
    }
    grupos.get(chave)!.itens.push(item);
  }
  // "atrasado" vem antes de qualquer semana, mesmo com concluído desta semana mais antigo na lista.
  const ordenados = [...grupos.values()].sort((a, b) =>
    a.chave === "atrasado" ? -1 : b.chave === "atrasado" ? 1 : a.chave.localeCompare(b.chave)
  );
  return { grupos: ordenados, anteriores, semData };
}
