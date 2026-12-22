import { formatDateLocal } from "@/lib/businessDays";
import { fimDaSemana } from "@/lib/semana";
import type { Grupo, ItemTrabalho } from "./useItensTrabalho";

const FAIXAS = ["Atrasadas", "Hoje", "Esta semana", "Depois", "Sem prazo", "Concluídas"] as const;

function faixa(item: ItemTrabalho, hoje: string, domingo: string): (typeof FAIXAS)[number] {
  if (item.status === "concluida") return "Concluídas";
  if (!item.prazo) return "Sem prazo";
  const prazo = item.prazo.slice(0, 10);
  if (prazo < hoje) return "Atrasadas";
  if (prazo === hoje) return "Hoje";
  return prazo <= domingo ? "Esta semana" : "Depois";
}

/** Agrupa por urgência, com a semana terminando no domingo. Faixa vazia não aparece. */
export function agruparPorPrazo(itens: ItemTrabalho[], agora: Date = new Date()): Grupo[] {
  const hoje = formatDateLocal(agora);
  const domingo = fimDaSemana(agora);
  return FAIXAS.map((f) => ({
    chave: f,
    titulo: f,
    itens: itens
      .filter((i) => faixa(i, hoje, domingo) === f)
      // Estável: dentro do mesmo dia fica a ordem escolhida pela pessoa.
      .sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? "")),
  })).filter((g) => g.itens.length > 0);
}
