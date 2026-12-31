import { useState } from "react";
import { Link } from "react-router-dom";
import { ImportadorDoApp, type TipoDeImportacao } from "@/components/cadastro/ImportadoresDoApp";
import type { ComprovanteLido } from "@/components/cadastro/LeitoresDoApp";
import { Button } from "@/components/ui/button";
import { AnexarADespesa } from "./AnexarADespesa";
import { arquivoDo, lembrarArquivo } from "./arquivos";
import type { DraftCampos, Leitura, OpcaoDeArquivo, useChat } from "./useChat";

const DESTINO: Record<TipoDeImportacao, { rota: string; onde: string }> = {
  clientes: { rota: "/clientes", onde: "Ver em Clientes" },
  fornecedores: { rota: "/fornecedores", onde: "Ver em Fornecedores" },
  lancamentos: { rota: "/gestao/financeiro", onde: "Ver no Financeiro" },
  projetos: { rota: "/projetos", onde: "Ver em Projetos" },
};

/** Compra no crédito se paga pela fatura: fica em aberto, com a competência no dia da compra. */
export function camposDoComprovante(c: ComprovanteLido): DraftCampos {
  const credito = c.forma_pagamento === "Cartão de Crédito";
  const pago = c.pago && !credito;
  return {
    descricao: c.descricao ?? c.fornecedor_nome ?? undefined,
    valor: c.valor ?? undefined,
    status: pago ? "Pago" : "Pendente",
    data_vencimento: c.data ?? undefined,
    data_pagamento: (pago && c.data) || undefined,
    data_competencia: (credito && c.data) || undefined,
    forma_pagamento: c.forma_pagamento ?? undefined,
    categoria_id: c.categoria_id ?? undefined,
    fornecedor_id: c.fornecedor_id ?? undefined,
    fornecedor_nome: c.fornecedor_nome ?? undefined,
    nota_fiscal: c.nota_fiscal ?? undefined,
  };
}

type Props = {
  leitura: Leitura;
  onFeito: (feito: NonNullable<Leitura["feito"]>) => void;
  onResponder: ReturnType<typeof useChat>["responderLocal"];
};

/** O que dá para fazer com o arquivo lido. Cada opção abre a tela do próprio app. */
export function OpcoesDoArquivo({ leitura, onFeito, onResponder }: Props) {
  const [aberta, setAberta] = useState<OpcaoDeArquivo | null>(null);
  const [verRepetidos, setVerRepetidos] = useState(false);
  const { chave, opcoes, repetidos = [], comprovante, feito } = leitura;
  const arquivo = arquivoDo(chave);

  if (feito)
    return (
      <p className="mt-3 text-sm text-muted-foreground">
        {feito.texto}{" "}
        <Link to={feito.rota} className="font-medium text-ink underline underline-offset-2">
          {feito.onde}
        </Link>
      </p>
    );

  const tocar = (o: OpcaoDeArquivo) => {
    if (o.acao !== "lancar") {
      setAberta(o);
      return;
    }
    if (!comprovante || !arquivo) return;
    const runId = `local:${crypto.randomUUID()}`;
    lembrarArquivo(runId, arquivo);
    onResponder({
      content: "Preenchi com o que estava no documento. Confira antes de lançar.",
      agentes: [{ agente: "financeiro", agente_label: "Financeiro" }],
      draft: {
        runId,
        entidade: "despesa",
        campos: camposDoComprovante(comprovante),
        custoCreditos: 0,
        status: "pendente",
      },
    });
  };

  const n = repetidos.length;
  return (
    <div className="mt-3">
      {!arquivo && opcoes.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          O arquivo não fica guardado na conversa. Mande de novo para usar.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {opcoes.map((o) => (
            <Button key={o.rotulo} type="button" variant="outline" className="h-11 md:h-10" onClick={() => tocar(o)}>
              {o.rotulo}
            </Button>
          ))}
          {n > 0 && (
            <Button
              type="button"
              variant="ghost"
              className="h-11 md:h-10"
              aria-expanded={verRepetidos}
              onClick={() => setVerRepetidos((v) => !v)}
            >
              {verRepetidos ? "Esconder repetidos" : n === 1 ? "Ver o repetido" : `Ver os ${n} repetidos`}
            </Button>
          )}
        </div>
      )}
      {verRepetidos && (
        <ul className="chega mt-3 max-h-60 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-ink-soft">
          {repetidos.map((nome, i) => (
            <li key={`${nome}-${i}`}>{nome}</li>
          ))}
        </ul>
      )}
      {arquivo && aberta?.acao === "anexar" && (
        <AnexarADespesa
          arquivo={arquivo}
          valor={comprovante?.valor ?? null}
          pago={!!comprovante?.pago}
          onFechar={() => setAberta(null)}
          onAnexado={(descricao) => onFeito({ texto: `Anexado a ${descricao}.`, ...DESTINO.lancamentos })}
        />
      )}
      {arquivo && aberta?.acao === "importar" && (
        <ImportadorDoApp
          tipo={aberta.tipo}
          arquivo={arquivo}
          onFechar={() => setAberta(null)}
          onImportado={() => onFeito({ texto: "Importado.", ...DESTINO[aberta.tipo] })}
        />
      )}
    </div>
  );
}
