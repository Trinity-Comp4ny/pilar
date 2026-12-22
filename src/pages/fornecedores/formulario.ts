export const CATEGORIAS_SUGERIDAS = ["Pisos e revestimentos", "Concreto", "Iluminação", "Móveis planejados"];
export const SEM_CATEGORIA = "__sem_categoria__";
export const chaveCategoria = (valor: string) => valor.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

export type FormState = {
  nome: string;
  cnpj: string;
  contato: string;
  email: string;
  telefone: string;
  categorias: string[];
};

export const EMPTY_FORM: FormState = { nome: "", cnpj: "", contato: "", email: "", telefone: "", categorias: [] };
