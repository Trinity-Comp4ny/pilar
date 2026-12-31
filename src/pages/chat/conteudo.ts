/**
 * Conteúdo dos arquivos da conversa, para o agente responder sobre eles. Quem abre o arquivo é o
 * navegador; o texto fica na memória da aba e vai junto de cada pergunta. Nada é gravado: recarregou a
 * página, o agente sabe só o nome e pede o arquivo de novo.
 */
import { supabase } from "@/integrations/supabase/client";
import { documentoParaIa } from "@/lib/documentoParaIa";
import { extrairTextoPdf } from "@/lib/pdfText";
import { type Celula, lerAbas } from "@/lib/planilha";
import { lerErro } from "@/lib/registroUpload";
import { arquivoDo, tipoDoArquivo } from "./arquivos";
import type { ArquivoDaMensagem, ConteudoDoArquivo } from "./chatTipos";

/** Os mesmos limites de `ai-chat/arquivo.ts`: passar deles derruba a pergunta inteira. */
const MAX_ARQUIVOS = 3;
const MAX_ABAS = 4;
const MAX_LINHAS = 2000;
/** Por aba: planilha larga leva menos linhas, para a pergunta não ficar pesada no celular. */
const MAX_CELULAS = 20_000;
const MAX_COLUNAS = 40;
const MAX_CELULA = 300;
const MAX_TEXTO = 200_000;
/** PDF escaneado às vezes traz só um carimbo digital: menos que isso, o conteúdo está na imagem. */
const TEXTO_MINIMO = 80;

/** O arquivo mandado junto da pergunta não abriu. A mensagem já é a que a pessoa lê. */
export class ArquivoIlegivel extends Error {}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

function celula(c: Celula): string | number | null {
  if (c === null || c === undefined || c === "") return null;
  // O Excel entrega a data à meia-noite local: as partes locais não deslocam o dia.
  if (c instanceof Date) {
    return Number.isNaN(c.getTime())
      ? null
      : `${c.getFullYear()}-${doisDigitos(c.getMonth() + 1)}-${doisDigitos(c.getDate())}`;
  }
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (typeof c === "boolean") return c ? "sim" : "não";
  return c.trim().slice(0, MAX_CELULA) || null;
}

/** Linhas da planilha com o título de cada coluna. O extrato de banco começa com o nome da conta, não com os títulos. */
export function emTabela(nome: string, brutas: Celula[][]): ConteudoDoArquivo {
  const linhas = brutas.map((l) => Array.from(l, celula)).filter((l) => l.some((c) => c !== null));
  const cheias = (l: (string | number | null)[]) => l.filter((c) => c !== null).length;
  const largura = Math.max(0, ...linhas.slice(0, 15).map(cheias));
  const ehTitulo = (l: (string | number | null)[]) =>
    cheias(l) >= Math.max(1, largura * 0.6) && l.every((c) => typeof c !== "number");
  const titulo = Math.max(0, linhas.slice(0, 15).findIndex(ehTitulo));
  const total = Math.min(MAX_COLUNAS, Math.max(1, ...linhas.map((l) => l.length)));
  const usados = new Map<string, number>();
  const colunas = Array.from({ length: total }, (_, i) => {
    const base = String(linhas[titulo]?.[i] ?? `Coluna ${i + 1}`).slice(0, 110);
    const vez = (usados.get(base) ?? 0) + 1;
    usados.set(base, vez);
    return vez === 1 ? base : `${base} (${vez})`;
  });
  const dados = linhas.slice(titulo + 1);
  return {
    formato: "tabela",
    nome,
    colunas,
    linhas: dados.slice(0, Math.min(MAX_LINHAS, Math.floor(MAX_CELULAS / total))).map((l) => l.slice(0, total)),
    total_linhas: dados.length,
  };
}

const emTexto = (nome: string, texto: string, cortado = false): ConteudoDoArquivo => ({
  formato: "texto",
  nome,
  texto: texto.slice(0, MAX_TEXTO),
  ...((cortado || texto.length > MAX_TEXTO) && { cortado: true }),
});

/** Foto ou PDF escaneado: não há texto no arquivo, então a IA transcreve (usa créditos, uma vez só). */
async function transcrever(nome: string, arquivo: File): Promise<ConteudoDoArquivo> {
  const { data, error } = await supabase.functions.invoke("arquivo-ler", { body: await documentoParaIa(arquivo) });
  if (error) throw new Error((await lerErro(error)).mensagem);
  const { texto = "", cortado } = (data ?? {}) as { texto?: string; cortado?: boolean };
  return emTexto(nome, texto, cortado);
}

/** Cada aba com dados é uma tabela, com o nome da aba quando há mais de uma. */
async function lerPlanilhaInteira(nome: string, arquivo: File): Promise<ConteudoDoArquivo[]> {
  const cheias = (await lerAbas(arquivo)).filter((a) => a.linhas.some((l) => l.some((c) => celula(c) !== null)));
  if (cheias.length === 0) return [emTexto(nome, "")];
  if (cheias.length === 1) return [emTabela(nome, cheias[0].linhas)];
  const fora = cheias.slice(MAX_ABAS).map((a) => a.nome);
  return [
    ...cheias
      .slice(0, MAX_ABAS)
      .map((a) => ({ ...emTabela(`${nome} (aba ${a.nome})`.slice(0, 200), a.linhas), aba: a.nome })),
    ...(fora.length > 0
      ? [
          {
            formato: "ausente" as const,
            nome,
            motivo: `só as ${MAX_ABAS} primeiras abas foram lidas. Ficaram de fora: ${fora.join(", ")}`.slice(0, 300),
          },
        ]
      : []),
  ];
}

/** O que o agente recebe da planilha, e o que a prévia mostra. */
export async function conteudoDaPlanilha(arquivo: File): Promise<ConteudoDoArquivo[]> {
  const nome = arquivo.name.slice(0, 200);
  // OFX é texto com marcações: o agente lê como está.
  if (/\.ofx$/i.test(nome)) return [emTexto(nome, new TextDecoder("windows-1252").decode(await arquivo.arrayBuffer()))];
  return lerPlanilhaInteira(nome, arquivo);
}

async function ler(arquivo: File, contar: (texto: string) => void): Promise<ConteudoDoArquivo[]> {
  const nome = arquivo.name.slice(0, 200);
  const tipo = tipoDoArquivo(arquivo);
  if (tipo === "planilha") {
    contar("Abrindo a planilha");
    try {
      return await conteudoDaPlanilha(arquivo);
    } catch {
      throw new Error("Não deu para abrir essa planilha. Use .xlsx, .xls ou .csv.");
    }
  }
  if (tipo === "pdf") {
    contar("Abrindo o arquivo");
    // PDF que o leitor não abre (protegido, corrompido) ainda pode ser lido como imagem.
    const texto = await extrairTextoPdf(arquivo).catch(() => "");
    if (texto.replace(/\s/g, "").length >= TEXTO_MINIMO) return [emTexto(nome, texto)];
  }
  contar(tipo === "pdf" ? "Lendo o documento" : "Lendo a imagem");
  return [await transcrever(nome, arquivo)];
}

const lidos = new Map<string, Promise<ConteudoDoArquivo[]>>();

/** Lê uma vez por arquivo. Falhou: a próxima pergunta tenta de novo. */
function conteudoDo(chave: string, arquivo: File, contar: (texto: string) => void): Promise<ConteudoDoArquivo[]> {
  let leitura = lidos.get(chave);
  if (!leitura) {
    leitura = ler(arquivo, contar);
    lidos.set(chave, leitura);
    leitura.catch(() => lidos.delete(chave));
  }
  return leitura;
}

/**
 * Conteúdo dos últimos arquivos da conversa. O que foi mandado agora (`atual`) tem que abrir; um mais
 * antigo que falhe não impede a pergunta, e o agente fica sabendo que não tem o conteúdo.
 */
export async function conteudosDaConversa(
  arquivos: ArquivoDaMensagem[],
  atual: ArquivoDaMensagem | undefined,
  signal: AbortSignal,
  contar: (texto: string) => void
): Promise<ConteudoDoArquivo[]> {
  const parou = new Promise<never>((_, falhar) => {
    const avisar = () => falhar(new DOMException("Interrompido", "AbortError"));
    if (signal.aborted) avisar();
    else signal.addEventListener("abort", avisar, { once: true });
  });
  const leituras = Promise.all(
    arquivos.slice(-MAX_ARQUIVOS).map(async (a): Promise<ConteudoDoArquivo[]> => {
      const arquivo = a.chave ? arquivoDo(a.chave) : undefined;
      const ausente: ConteudoDoArquivo = { formato: "ausente", nome: a.nome.slice(0, 200) };
      if (!a.chave || !arquivo) return [ausente];
      try {
        return await conteudoDo(a.chave, arquivo, contar);
      } catch (e) {
        if (a.chave !== atual?.chave) return [ausente];
        throw new ArquivoIlegivel(e instanceof Error && e.message ? e.message : "Não deu para ler esse arquivo.");
      }
    })
  );
  return (await Promise.race([leituras, parou])).flat();
}
