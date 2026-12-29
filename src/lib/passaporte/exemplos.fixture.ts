import type { AmbientePassaporte, FotoPassaporte, ItemPassaporte, TipoItem } from "./conteudo";

const quando = "2026-12-01T12:00:00Z";
const comum = { empresa_id: "e1", obra_id: "o1", created_at: quando, updated_at: quando, ordem: 1 };

export const obraExemplo = {
  nome: "Reforma Parque das Águas",
  localizacao: "Rua das Acácias, 120",
  cidade: "São Paulo",
  data_fim_real: "2027-03-18" as string | null,
  data_fim_prevista: "2027-03-20" as string | null,
  responsavel: { nome: "Marina Duarte" } as { nome: string } | null,
};

export const ambiente = (id: string, nome: string, extra: Partial<AmbientePassaporte> = {}): AmbientePassaporte => ({
  ...comum,
  id,
  nome,
  pavimento: null,
  area_m2: null,
  observacoes: null,
  ...extra,
});

export const item = (tipo: TipoItem, titulo: string, extra: Partial<ItemPassaporte> = {}): ItemPassaporte => ({
  ...comum,
  id: `i-${titulo}`,
  ambiente_id: null,
  tipo,
  titulo,
  onde: null,
  referencia: null,
  responsavel: null,
  contato: null,
  frequencia: null,
  vale_ate: null,
  ...extra,
});

export const foto = (
  id: string,
  ambiente_id: string | null,
  path: string,
  legenda: string | null = null
): FotoPassaporte => ({
  id,
  empresa_id: "e1",
  obra_id: "o1",
  created_at: quando,
  ordem: 1,
  ambiente_id,
  registro_id: "r1",
  path,
  legenda,
  registro: { data_registro: "2026-11-26" },
});
