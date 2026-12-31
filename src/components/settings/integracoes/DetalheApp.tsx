import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PedidosDoApp } from "../PedidosDoApp";
import { type AppDeIa, revogarConexao } from "./appsDeIa";
import { NIVEIS, NivelSeletor } from "./NivelSeletor";
import { type Linha, GRUPOS, LINHAS, nivelDe, useNiveis } from "./niveis";

type Props = {
  app: AppDeIa;
  /** Conexões dos outros apps: os pedidos delas ficam de fora daqui. */
  outras: string[];
  onMudou: () => Promise<unknown>;
  onVerHistorico: () => void;
};

export function DetalheApp({ app, outras, onMudou, onVerHistorico }: Props) {
  const { pode, mudar, salvando } = useNiveis(app, onMudou);
  /** Só "Editar" pede confirmação: baixar o acesso vale na hora. */
  const [editar, setEditar] = useState<{ nome: string; linhas: Linha[] } | null>(null);
  const [limpando, setLimpando] = useState(false);

  const escolher = (nome: string, linhas: Linha[], nivel: number) => {
    if (nivel === 2) setEditar({ nome, linhas });
    else void mudar(linhas, nivel);
  };
  const niveis = LINHAS.map((linha) => nivelDe(app.atual, linha));
  // "Tudo" só marca um nível quando todas as linhas estão nele (ou no mais próximo que têm).
  const geral = NIVEIS.map((_, n) => n).find((n) =>
    LINHAS.every((linha, i) => niveis[i] === (n === 1 && linha.semConsulta ? 0 : n))
  );

  const limpar = async () => {
    setLimpando(true);
    try {
      for (const { id } of app.antigas) await revogarConexao(id);
      toast.success("Conexões antigas desconectadas");
    } catch {
      toast.error("Não foi possível desconectar", { description: "Tente novamente." });
    } finally {
      await onMudou();
      setLimpando(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium text-ink">Tudo</p>
        <NivelSeletor
          nome="Tudo"
          nivel={geral ?? null}
          bloqueados={[salvando, salvando, salvando || !LINHAS.some(pode)]}
          onMudar={(n) => escolher("tudo", LINHAS, n)}
        />
      </div>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {GRUPOS.map((grupo) => (
          <section key={grupo.nome} aria-label={grupo.nome} className="px-3 py-1.5">
            <h3 className="pt-1 text-xs text-muted-foreground">{grupo.nome}</h3>
            <ul className="divide-y divide-border">
              {grupo.linhas.map((linha) => {
                const i = LINHAS.indexOf(linha);
                return (
                  <li
                    key={linha.area}
                    className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{linha.nome}</p>
                      {(niveis[i] === null || linha.nota) && (
                        <p className="text-xs text-muted-foreground">
                          {niveis[i] === null ? "Indisponível" : linha.nota}
                        </p>
                      )}
                    </div>
                    <NivelSeletor
                      nome={linha.nome}
                      nivel={niveis[i]}
                      semConsulta={linha.semConsulta}
                      bloqueados={[
                        salvando || niveis[i] === null,
                        salvando || niveis[i] === null,
                        salvando || niveis[i] === null || !pode(linha),
                      ]}
                      onMudar={(n) => escolher(linha.nome.toLowerCase(), [linha], n)}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Exclusão e envio ao cliente: só na Pilar.</p>
      <div className="rounded-xl border border-border bg-card px-4">
        <PedidosDoApp excluir={outras} />
        <button
          type="button"
          onClick={onVerHistorico}
          className="flex min-h-11 w-full items-center justify-between border-t border-border py-3 text-sm font-medium text-ink"
        >
          Ver histórico
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
        </button>
      </div>
      {app.antigas.length > 0 && (
        <Button variant="outline" size="sm" loading={limpando} onClick={() => void limpar()}>
          Desconectar conexões antigas ({app.antigas.length})
        </Button>
      )}
      <ConfirmDialog
        open={!!editar}
        onOpenChange={(open) => {
          if (!open && !salvando) setEditar(null);
        }}
        title={`Permitir editar ${editar?.nome ?? ""}?`}
        description="O app pede seu sim na conversa. O que mexe em dinheiro você aprova na Pilar."
        itemName={app.nome}
        confirmText="Autorizar"
        variant="default"
        loading={salvando}
        keepOpen
        onConfirm={() => {
          if (editar) void mudar(editar.linhas, 2).then(() => setEditar(null));
        }}
      />
    </div>
  );
}
