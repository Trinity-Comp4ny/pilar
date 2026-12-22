import { normalizar } from "@/lib/ajudaBusca";
import { onlyDigits, validateCNPJ, validateCPF, validateEmail } from "@/lib/maskUtils";
import type { Celula } from "@/lib/planilha";

export type TipoContato = "clientes" | "fornecedores";

export interface ContatoImportado {
  nome: string;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  categorias: string[];
}

export interface PlanoContatos {
  novos: ContatoImportado[];
  /** Já cadastrados ou repetidos na planilha: não entram. */
  repetidos: string[];
  avisos: string[];
  erro?: string;
}

export const LIMITE_LINHAS = 1000;

const COLUNAS: Record<keyof ContatoImportado, string[]> = {
  nome: ["nome", "razao social", "nome fantasia", "cliente", "fornecedor", "empresa", "nome completo"],
  documento: ["cnpj", "cpf", "cpf/cnpj", "cnpj/cpf", "documento", "cpf cnpj"],
  telefone: ["telefone", "celular", "whatsapp", "fone", "tel"],
  email: ["email", "e-mail"],
  endereco: ["endereco"],
  categorias: ["categoria", "categorias", "tipo de servico", "segmento"],
};

export const MODELO_CONTATOS: Record<TipoContato, string> = {
  clientes:
    "Nome;CPF/CNPJ;Telefone;E-mail;Endereço\nConstrutora Exemplo;;(11) 90000-0000;contato@exemplo.com;Rua Exemplo, 100\n",
  fornecedores:
    "Nome;CNPJ;Telefone;E-mail;Categoria\nMadeireira Exemplo;;(11) 90000-0000;vendas@exemplo.com;Madeira, Portas\n",
};

const texto = (c: Celula) => (c === null || c === undefined ? "" : String(c).trim());

/** Planilha guarda documento como número e come o zero da frente: 1234567000195 é 01234567000195. */
function documentoDe(celula: Celula, soCnpj: boolean): string {
  const digitos = onlyDigits(texto(celula));
  if (!digitos) return "";
  const cnpj = digitos.padStart(14, "0");
  if (digitos.length > 11 || soCnpj) return validateCNPJ(cnpj) ? cnpj : "invalido";
  const cpf = digitos.padStart(11, "0");
  return validateCPF(cpf) ? cpf : validateCNPJ(cnpj) ? cnpj : "invalido";
}

/** Lê a planilha e separa o que entra do que já existe. Pura: quem grava é o hook. */
export function planejarContatos(
  linhas: ReadonlyArray<ReadonlyArray<Celula>>,
  existentes: ReadonlyArray<{ nome: string; documento: string | null }>,
  tipo: TipoContato
): PlanoContatos {
  const vazio = { novos: [], repetidos: [], avisos: [] };
  const cabecalho = linhas.findIndex((l) => l.some((c) => COLUNAS.nome.includes(normalizar(texto(c)))));
  if (cabecalho < 0) return { ...vazio, erro: 'Não achei a coluna "Nome" na planilha.' };
  const titulos = linhas[cabecalho].map((c) => normalizar(texto(c)));
  const coluna = (campo: keyof ContatoImportado) => titulos.findIndex((t) => COLUNAS[campo].includes(t));
  const onde = {
    nome: coluna("nome"),
    documento: coluna("documento"),
    telefone: coluna("telefone"),
    email: coluna("email"),
    endereco: coluna("endereco"),
    categorias: coluna("categorias"),
  };

  const documentos = new Set(existentes.map((e) => onlyDigits(e.documento)).filter(Boolean));
  const nomes = new Set(existentes.map((e) => normalizar(e.nome.trim())));
  const plano: PlanoContatos = { novos: [], repetidos: [], avisos: [] };

  linhas.slice(cabecalho + 1).forEach((linha, i) => {
    const numero = cabecalho + i + 2;
    const ler = (campo: keyof typeof onde) => (onde[campo] < 0 ? "" : texto(linha[onde[campo]]));
    if (linha.every((c) => !texto(c))) return;
    const nome = ler("nome").slice(0, 200);
    if (!nome) {
      plano.avisos.push(`Linha ${numero}: sem nome, não entra.`);
      return;
    }
    let documento = onde.documento < 0 ? "" : documentoDe(linha[onde.documento], tipo === "fornecedores");
    if (documento === "invalido") {
      plano.avisos.push(`Linha ${numero}: documento de ${nome} não confere, entra sem ele.`);
      documento = "";
    }
    let email = ler("email");
    if (email && !validateEmail(email)) {
      plano.avisos.push(`Linha ${numero}: e-mail de ${nome} não confere, entra sem ele.`);
      email = "";
    }
    // Com documento, é ele que diz quem é: duas empresas podem ter o mesmo nome.
    if (documento ? documentos.has(documento) : nomes.has(normalizar(nome))) {
      plano.repetidos.push(nome);
      return;
    }
    if (documento) documentos.add(documento);
    nomes.add(normalizar(nome));
    plano.novos.push({
      nome,
      documento: documento || null,
      telefone: onlyDigits(ler("telefone")) || null,
      email: email || null,
      endereco: ler("endereco") || null,
      categorias: [
        ...new Set(
          ler("categorias")
            .split(/[,;/]/)
            .map((c) => c.trim())
            .filter(Boolean)
        ),
      ],
    });
  });

  if (plano.novos.length > LIMITE_LINHAS) {
    return {
      ...vazio,
      erro: `São ${plano.novos.length} nomes novos. O limite é ${LIMITE_LINHAS} por vez: divida a planilha.`,
    };
  }
  return plano;
}
