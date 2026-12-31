/** Descobre do que é a planilha pelo pedido, pelo nome do arquivo e pelos títulos das colunas. */
import type { TipoDeImportacao } from "@/components/cadastro/ImportadoresDoApp";
import { normalizarCelula, type Celula } from "@/lib/planilha";

const DICAS: [RegExp, TipoDeImportacao][] = [
  [/fornecedor/, "fornecedores"],
  [/cliente/, "clientes"],
  [/extrato|fatura|lancamento|despesa|receita|gasto|pagamento|recebimento/, "lancamentos"],
  [/projeto/, "projetos"],
];
const VALOR = ["valor", "debito", "credito", "entrada", "saida", "total", "preco"];
const DATA = ["data", "vencimento", "lancamento", "competencia", "pagamento"];
const CONTATO = ["cnpj", "cpf", "documento", "telefone", "celular", "whatsapp", "fone", "email", "e-mail"];
const PROJETO = ["projeto", "projetos", "empreendimento"];
const DE_PROJETO = ["disciplina", "prazo", "situacao", "status", "area", "inicio", "entrega", "previsao", "escopo"];

const texto = (c: Celula) => (c instanceof Date ? "" : normalizarCelula(c));

/** Linhas com conteúdo, sem a dos títulos. */
export const contarLinhas = (linhas: Celula[][]) =>
  Math.max(0, linhas.filter((l) => l.some((c) => String(c ?? "").trim())).length - 1);

/** Tipos possíveis, do mais provável para o menos. Um só: dá para ir direto. Vazio: não reconheceu. */
export function entenderPlanilha(linhas: Celula[][], nomeDoArquivo: string, pedido: string): TipoDeImportacao[] {
  // O que a pessoa escreveu manda no resto; o nome do arquivo vem depois.
  for (const pista of [pedido, nomeDoArquivo]) {
    const achado = DICAS.find(([re]) => re.test(normalizarCelula(pista)));
    if (achado) return [achado[1]];
  }
  const tem = (titulos: string[], palavras: string[]) =>
    titulos.some((t) => palavras.some((p) => t === p || t.startsWith(`${p} `) || t.startsWith(`${p}/`)));
  // Os títulos nem sempre estão na primeira linha: extrato de banco começa com o nome da conta.
  for (const linha of linhas.slice(0, 15)) {
    const t = linha.map(texto).filter(Boolean);
    if (t.length < 2) continue;
    if (tem(t, PROJETO) && tem(t, DE_PROJETO) && !tem(t, ["vencimento"])) return ["projetos"];
    if (tem(t, VALOR) && tem(t, DATA)) return ["lancamentos"];
    if (tem(t, CONTATO)) {
      if (tem(t, ["fornecedor", "categoria", "segmento"])) return ["fornecedores"];
      if (tem(t, ["cliente"])) return ["clientes"];
      return ["clientes", "fornecedores"];
    }
  }
  return [];
}
