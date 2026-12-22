import { describe, expect, it } from "vitest";
import {
  acoesPossiveis,
  categoriaLabel,
  codigo,
  estaVencido,
  eventoTexto,
  filtrarApontamentos,
  prioridadeDef,
  RECORTES,
  type Apontamento,
  type FiltroApontamentos,
} from "./apontamentos";

const HOJE = "2026-12-22";
const ap = (numero: number, p: Partial<Apontamento> = {}): Apontamento => ({
  id: `a${numero}`,
  numero,
  titulo: `Título ${numero}`,
  descricao: null,
  categoria: "interferencia",
  prioridade: "media",
  situacao: "aberto",
  local: null,
  evidencia: null,
  responsavel_id: null,
  prazo: null,
  documento_versao_id: null,
  apontamento_disciplinas: [{ disciplina_id: "d1", respondida_em: null }],
  ...p,
});
const livre: FiltroApontamentos = { recorte: null, disciplina: "todas", responsavel: "todos", busca: "" };
const nums = (l: Apontamento[]) => l.map((a) => a.numero);

describe("apontamentos", () => {
  it("ordena abertos, prioridade, prazo e número", () => {
    const lista = [
      ap(1, { situacao: "resolvido", prioridade: "critica" }),
      ap(2),
      ap(3, { prazo: "2027-01-01" }),
      ap(4, { prioridade: "alta" }),
      ap(5),
    ];
    expect(nums(filtrarApontamentos(lista, livre, HOJE))).toEqual([4, 3, 2, 5, 1]);
  });

  it("filtra por recorte, disciplina, responsável e busca", () => {
    const lista = [
      ap(1, { prazo: "2026-12-21", responsavel_id: "p1", local: "Banheiro 2" }),
      ap(2, { prazo: "2026-12-22", prioridade: "critica" }),
      ap(3, { situacao: "aguardando_validacao", prazo: "2026-12-01" }),
      ap(4, { situacao: "resolvido", apontamento_disciplinas: [{ disciplina_id: "d2", respondida_em: null }] }),
      ap(5, { situacao: "cancelado" }),
    ];
    const com = (p: Partial<FiltroApontamentos>) => nums(filtrarApontamentos(lista, { ...livre, ...p }, HOJE)).sort();
    expect(com({ recorte: "abertos" })).toEqual([1, 2, 3]);
    expect(com({ recorte: "criticos" })).toEqual([2]);
    expect(com({ recorte: "vencidos" })).toEqual([1]);
    expect(com({ recorte: "validar" })).toEqual([3]);
    expect(com({ recorte: "resolvidos" })).toEqual([4]);
    expect(com({ disciplina: "d2" })).toEqual([4]);
    expect(com({ responsavel: "p1" })).toEqual([1]);
    expect(com({ responsavel: "sem" })).toEqual([2, 3, 4, 5]);
    expect(com({ busca: "banheiro" })).toEqual([1]);
    expect(com({ busca: "ap-004" })).toEqual([4]);
    expect(RECORTES).toHaveLength(5);
  });

  it("vence só com prazo passado e enquanto alguém ainda precisa corrigir", () => {
    expect(estaVencido({ situacao: "aberto", prazo: null }, HOJE)).toBe(false);
    expect(estaVencido({ situacao: "em_correcao", prazo: "2026-12-21" }, HOJE)).toBe(true);
    expect(estaVencido({ situacao: "resolvido", prazo: "2026-12-21" }, HOJE)).toBe(false);
  });

  it("só a coordenação valida, devolve e reabre", () => {
    expect(acoesPossiveis("aberto", false)).toEqual(["iniciar", "analisar"]);
    expect(acoesPossiveis("em_analise", false)).toEqual(["iniciar"]);
    expect(acoesPossiveis("em_correcao", false)).toEqual(["responder"]);
    expect(acoesPossiveis("aguardando_validacao", false)).toEqual([]);
    expect(acoesPossiveis("aguardando_validacao", true)).toEqual(["validar", "devolver"]);
    expect(acoesPossiveis("resolvido", false)).toEqual([]);
    expect(acoesPossiveis("cancelado", true)).toEqual(["reabrir"]);
  });

  it("escreve código, categoria, prioridade e evento, com saída para valor desconhecido", () => {
    expect(codigo(7)).toBe("AP-007");
    expect(categoriaLabel("definicao")).toBe("Definição");
    expect(categoriaLabel("outra")).toBe("outra");
    expect(prioridadeDef("x" as never).label).toBe("Média");
    expect(eventoTexto({ acao: "responder", detalhe: "Hidráulico" })).toBe("respondeu por Hidráulico");
    expect(eventoTexto({ acao: "responder", detalhe: null })).toBe("respondeu");
    expect(eventoTexto({ acao: "criou", detalhe: "ata: Reunião 1" })).toBe("criou o apontamento (ata: Reunião 1)");
    expect(eventoTexto({ acao: "nova", detalhe: null })).toBe("nova");
  });
});
