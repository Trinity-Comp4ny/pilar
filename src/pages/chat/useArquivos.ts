import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { TipoDeImportacao } from "@/components/cadastro/ImportadoresDoApp";
import {
  lerProjetosDaPlanilha,
  NaoEComprovante,
  useLerComprovante,
  type ComprovanteLido,
} from "@/components/cadastro/LeitoresDoApp";
import { nomesDosProjetos } from "@/components/cadastro/nomesDosProjetos";
import { lerExistentes } from "@/hooks/useImportarContatos";
import { usePermissions } from "@/hooks/usePermissions";
import { supabase } from "@/integrations/supabase/client";
import { analytics } from "@/lib/analytics";
import { formatBytes, formatCurrency, formatDate } from "@/lib/format";
import { planejarContatos } from "@/lib/importarContatos";
import { lerPlanilha } from "@/lib/planilha";
import { arquivoDo, erroDoAnexo, lembrarArquivo, tipoDoArquivo, VISUAL_DO_ARQUIVO } from "./arquivos";
import { contarLinhas, entenderPlanilha } from "./entenderPlanilha";
import { ehPergunta, pedeParaUsarOArquivo } from "./pedidoDoArquivo";
import { agenteDe } from "./time";
import type {
  ArquivoDaMensagem,
  Etapa,
  OpcaoDeArquivo,
  OpcoesDeEnvio,
  RespostaLocal,
  TipoDeArquivo,
  useChat,
} from "./useChat";

export type Anexo = { arquivo: File; tipo: TipoDeArquivo; detalhe: string };

const PERGUNTA = "O que dá para fazer com isso?";
const DONO: Record<TipoDeImportacao, string> = {
  clientes: "comercial",
  fornecedores: "financeiro",
  lancamentos: "financeiro",
  projetos: "projetos",
};
const IMPORTAR: Record<TipoDeImportacao, string> = {
  clientes: "Importar como clientes",
  fornecedores: "Importar como fornecedores",
  lancamentos: "Importar lançamentos",
  projetos: "Importar projetos",
};
const SEM_ACESSO = "Seu acesso não permite cadastrar o que veio nesse arquivo. Peça a quem administra a conta.";

const doAgente = (id: string) => [{ agente: id, agente_label: agenteDe(id).nome }];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const importar = (tipo: TipoDeImportacao, rotulo = IMPORTAR[tipo]): OpcaoDeArquivo => ({
  acao: "importar",
  tipo,
  rotulo,
});
/** Erro escrito para a pessoa ler: as leituras do app já lançam assim. */
const motivo = (e: unknown) => (e instanceof Error && e.message ? e.message : "Não deu para ler esse arquivo.");

/** "É um comprovante de R$ 248,90 para a Papelaria Central, pago em 28/12/2026 (PIX)." */
function descreverComprovante(c: ComprovanteLido): string {
  const partes = [c.pago ? "É um comprovante" : "É uma conta a pagar"];
  if (c.valor) partes.push(`de ${formatCurrency(c.valor)}`);
  if (c.fornecedor_nome) partes.push(`${c.pago ? "para" : "de"} ${c.fornecedor_nome}`);
  let frase = partes.join(" ");
  if (c.data) frase += c.pago ? `, pago em ${formatDate(c.data)}` : `, com vencimento em ${formatDate(c.data)}`;
  if (c.pago && c.forma_pagamento) frase += ` (${c.forma_pagamento})`;
  return `${frase}.`;
}

/** Despesa do mesmo valor já lançada: evita pagar ou lançar duas vezes. */
async function despesaDoMesmoValor(valor: number | null) {
  if (!valor) return null;
  const { data, error } = await supabase
    .from("despesas")
    .select("id, descricao, data_vencimento")
    .eq("valor", valor)
    .is("deleted_at", null)
    .order("data_vencimento", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

type Conversa = Pick<ReturnType<typeof useChat>, "turnoLocal" | "send" | "messages">;
type Contar = (e: Etapa) => void;

/** Arquivo na conversa: anexar, ler com os leitores do app e oferecer o que dá para fazer. */
export function useArquivos(chat: Conversa) {
  const [anexo, setAnexo] = useState<Anexo | null>(null);
  const { can } = usePermissions();
  const { mutateAsync: lerComprovante } = useLerComprovante();
  const { turnoLocal, send, messages } = chat;

  const pode = useCallback(
    (tipo: TipoDeImportacao) =>
      tipo === "clientes"
        ? can("clientes", "create")
        : tipo === "fornecedores"
          ? can("obras", "create")
          : tipo === "lancamentos"
            ? can("financeiro", "edit")
            : can("projetos", "create"),
    [can]
  );

  const anexar = useCallback((arquivo: File | undefined) => {
    if (!arquivo) return;
    const erro = erroDoAnexo(arquivo);
    const tipo = tipoDoArquivo(arquivo);
    if (erro || !tipo) {
      toast.error("Não dá para usar esse arquivo", { description: erro ?? undefined });
      return;
    }
    const { rotulo } = VISUAL_DO_ARQUIVO[tipo];
    setAnexo({ arquivo, tipo, detalhe: `${rotulo}, ${formatBytes(arquivo.size)}` });
    if (tipo !== "planilha" || /\.ofx$/i.test(arquivo.name)) return;
    // Quantas linhas diz mais que o tamanho. Não leu: fica o tamanho, e o envio explica o problema.
    lerPlanilha(arquivo)
      .then((linhas) =>
        setAnexo((atual) =>
          atual?.arquivo === arquivo
            ? { ...atual, detalhe: `${rotulo}, ${plural(contarLinhas(linhas), "linha", "linhas")}` }
            : atual
        )
      )
      .catch(() => undefined);
  }, []);

  const lerAPlanilha = async (arquivo: File, chave: string, pedido: string, contar: Contar): Promise<RespostaLocal> => {
    contar({ texto: "Abrindo a planilha" });
    const ofx = /\.ofx$/i.test(arquivo.name);
    const linhas = ofx
      ? []
      : await lerPlanilha(arquivo).catch(() => {
          throw new Error("Não deu para abrir essa planilha. Use .xlsx, .xls ou .csv.");
        });
    const total = contarLinhas(linhas);
    if (!ofx && total === 0) throw new Error("A planilha está vazia.");
    const achados = ofx ? (["lancamentos"] as const) : entenderPlanilha(linhas, arquivo.name, pedido);
    const tipos = achados.filter(pode);
    const lidoDe = VISUAL_DO_ARQUIVO.planilha.lidoDe;
    if (achados.length === 0 || tipos.length > 1) {
      const opcoes = (tipos.length > 1 ? tipos : (Object.keys(IMPORTAR) as TipoDeImportacao[]).filter(pode)).map((t) =>
        importar(t)
      );
      if (opcoes.length === 0) return { content: SEM_ACESSO, agentes: doAgente("geral") };
      const oQue = tipos.length > 1 ? "contatos" : plural(total, "linha", "linhas");
      return {
        content:
          tipos.length > 1
            ? `A planilha tem ${plural(total, "contato", oQue)}. São clientes ou fornecedores?`
            : `A planilha tem ${oQue}, mas não reconheci as colunas. O que ela traz?`,
        agentes: doAgente("geral"),
        leitura: { chave, opcoes },
        lidoDe,
      };
    }
    const tipo = tipos[0];
    if (!tipo) return { content: SEM_ACESSO, agentes: doAgente(DONO[achados[0]]) };
    const agentes = doAgente(DONO[tipo]);
    const assumiu = (texto: string) => contar({ texto, agente: DONO[tipo] });
    const responder = (content: string, opcoes: OpcaoDeArquivo[], repetidos?: string[]): RespostaLocal => ({
      content,
      agentes,
      lidoDe,
      leitura: { chave, opcoes, repetidos },
    });

    if (tipo === "lancamentos") {
      return responder(
        ofx
          ? "É um extrato do banco. Abro a lista para você conferir, com o que já está lançado marcado."
          : `A planilha tem ${plural(total, "linha", "linhas")} de lançamentos. Abro a lista para você conferir, com o que já está lançado marcado.`,
        [importar(tipo, "Conferir e importar")]
      );
    }
    assumiu("Procurando repetidos");
    if (tipo === "projetos") {
      const hoje = new Date().toLocaleDateString("sv-SE");
      const { projetos, erro } = lerProjetosDaPlanilha(linhas, await nomesDosProjetos(), hoje);
      if (erro) throw new Error(erro);
      return responder(
        ...resumo("projeto", "projetos", projetos.filter((p) => !p.repetido).length, tipo, [
          ...projetos.filter((p) => p.repetido).map((p) => p.nome),
        ])
      );
    }
    const plano = planejarContatos(linhas, await lerExistentes(tipo), tipo);
    if (plano.erro) throw new Error(plano.erro);
    const um = tipo === "clientes" ? "cliente" : "fornecedor";
    const varios = tipo === "clientes" ? "clientes" : "fornecedores";
    return responder(...resumo(um, varios, plano.novos.length, tipo, plano.repetidos));
  };

  const lerDocumento = async (
    { arquivo, tipo }: Anexo,
    chave: string,
    pedido: string,
    contar: Contar
  ): Promise<RespostaLocal> => {
    contar({ texto: tipo === "pdf" ? "Abrindo o arquivo" : "Abrindo a imagem" });
    const lidoDe = VISUAL_DO_ARQUIVO[tipo].lidoDe;
    const pistas = `${pedido} ${arquivo.name}`;
    const projeto = (content: string): RespostaLocal => ({
      content,
      agentes: doAgente("projetos"),
      leitura: { chave, opcoes: [importar("projetos", "Ler e montar o projeto")] },
    });
    if (/proposta|contrato|projeto/i.test(pistas) && pode("projetos"))
      return projeto(
        "Posso ler a proposta e montar o projeto com cliente, valor, prazo e disciplinas. Você confere antes."
      );
    if (!pode("lancamentos")) return { content: SEM_ACESSO, agentes: doAgente("geral") };
    if (tipo === "pdf" && /extrato|fatura/i.test(pistas))
      return {
        content: "Leio os lançamentos desse PDF e abro a lista para você conferir antes de gravar.",
        agentes: doAgente("financeiro"),
        leitura: { chave, opcoes: [importar("lancamentos", "Ler e conferir")] },
      };

    contar({ texto: "Lendo o documento", agente: "financeiro" });
    let comprovante: ComprovanteLido;
    try {
      comprovante = await lerComprovante(arquivo);
    } catch (e) {
      if (!(e instanceof NaoEComprovante)) throw e;
      if (pode("projetos"))
        return projeto("Não parece um comprovante. Se for uma proposta ou um contrato, leio e monto o projeto.");
      throw new Error("Não parece um comprovante. Tente outra foto ou escreva o que você precisa.");
    }
    contar({ texto: "Procurando essa despesa", agente: "financeiro" });
    const igual = await despesaDoMesmoValor(comprovante.valor);
    const situacao = igual
      ? `Já existe uma despesa desse valor: ${igual.descricao}${igual.data_vencimento ? `, de ${formatDate(igual.data_vencimento)}` : ""}.`
      : "Não achei uma despesa desse valor lançada.";
    const lancar: OpcaoDeArquivo = { acao: "lancar", rotulo: "Lançar como despesa" };
    const juntar: OpcaoDeArquivo = { acao: "anexar", rotulo: igual ? "Anexar a essa despesa" : "Anexar a uma despesa" };
    return {
      content: `${descreverComprovante(comprovante)} ${situacao} O que você quer fazer?`,
      agentes: doAgente("financeiro"),
      lidoDe,
      leitura: { chave, comprovante, opcoes: igual ? [juntar, lancar] : [lancar, juntar] },
    };
  };

  /** Lê com os leitores do app e mostra o que dá para fazer. */
  const oferecer = (alvo: Anexo, chave: string, texto: string, naMensagem?: ArquivoDaMensagem) =>
    void turnoLocal({ content: texto.trim() || PERGUNTA, arquivo: naMensagem }, async (contar) => {
      try {
        return alvo.tipo === "planilha"
          ? await lerAPlanilha(alvo.arquivo, chave, texto, contar)
          : await lerDocumento(alvo, chave, texto, contar);
      } catch (e) {
        return { content: motivo(e), erro: true };
      }
    });

  const enviar = (texto: string, opcoes?: OpcoesDeEnvio) => {
    if (!anexo) return;
    const { arquivo, tipo, detalhe } = anexo;
    const chave = crypto.randomUUID();
    const naMensagem: ArquivoDaMensagem = { nome: arquivo.name, tipo, detalhe, chave };
    lembrarArquivo(chave, arquivo);
    setAnexo(null);
    const pergunta = ehPergunta(texto);
    analytics.track("ia_arquivo_enviado", { tipo, pergunta });
    if (pergunta) void send(texto, opcoes, naMensagem);
    else oferecer(anexo, chave, texto, naMensagem);
  };

  /** "Agora importa": usa o último arquivo da conversa, se ele ainda estiver aberto. Diz se assumiu o pedido. */
  const reusar = (texto: string): boolean => {
    if (!pedeParaUsarOArquivo(texto)) return false;
    const ultimo = messages.flatMap((m) => m.arquivo ?? []).at(-1);
    const arquivo = ultimo?.chave ? arquivoDo(ultimo.chave) : undefined;
    if (!ultimo?.chave || !arquivo) return false;
    oferecer({ arquivo, tipo: ultimo.tipo, detalhe: ultimo.detalhe }, ultimo.chave, texto);
    return true;
  };

  return { anexo, anexar, tirar: () => setAnexo(null), enviar, reusar };
}

/** Texto e opções de uma planilha de cadastros: o que entra e o que já existe. */
function resumo(
  um: string,
  varios: string,
  novos: number,
  tipo: TipoDeImportacao,
  repetidos: string[]
): [string, OpcaoDeArquivo[], string[]] {
  const n = repetidos.length;
  const total = `A planilha tem ${plural(novos + n, um, varios)}.`;
  if (novos === 0) return [`${total} Todos são repetidos: nada a importar.`, [], repetidos];
  const botao = importar(tipo, `Conferir e importar ${novos}`);
  if (n === 0) return [`${total} ${novos === 1 ? "É novo" : "Todos são novos"}.`, [botao], repetidos];
  return [
    `${total} ${novos === 1 ? "1 é novo" : `${novos} são novos`} e ${n === 1 ? "1 é repetido" : `${n} são repetidos`}. Posso importar só os novos.`,
    [botao],
    repetidos,
  ];
}
