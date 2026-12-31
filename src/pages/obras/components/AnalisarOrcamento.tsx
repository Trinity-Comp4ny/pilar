import { AreaDeSoltar } from "@/components/arquivo/AreaDeSoltar";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertTriangle, Sparkles, X } from "lucide-react";
import { BusyMark } from "@/components/motion/BusyMark";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useImportarOrcamento,
  useSalvarPropostasEmLote,
  useSaveProposta,
  type PropostaComparativa,
  type PropostaItemInput,
} from "@/pages/obras/hooks/useObraCotacoes";
import { toItemDraft, type ItemDraft } from "@/pages/obras/lib/itensProposta";
import { ImportStepper, useImportSteps } from "./ImportStepper";
import { ItensEditor } from "./ItensEditor";

type PropostaDraft = {
  fornecedor_nome: string;
  quantidade: string;
  unidade: string;
  valor_a_vista: string;
  valor_parcelado: string;
  condicao: string;
  confianca: number;
};

const ACCEPT_ORCAMENTO = "application/pdf,image/png,image/jpeg,image/webp";

/**
 * Sobe um orçamento (PDF/imagem); a IA CLASSIFICA sozinha (comparativo entre lojas
 * ou cesta de um fornecedor) e mostra o preview certo. Um botão só, sem o usuário
 * escolher o tipo.
 */
export function AnalisarOrcamento({
  obraId,
  cotacaoId,
  contexto,
  podeEnviar,
  children,
}: {
  obraId: string;
  cotacaoId: string;
  contexto: string;
  podeEnviar: boolean;
  /** O detalhe da cotação inteiro aceita o arquivo arrastado; o botão entra onde a tela quiser. */
  children: (botao: ReactNode) => ReactNode;
}) {
  const importar = useImportarOrcamento();
  const salvarLote = useSalvarPropostasEmLote(obraId, cotacaoId);
  const save = useSaveProposta(obraId, cotacaoId);
  const fileRef = useRef<HTMLInputElement>(null);
  const step = useImportSteps(importar.isPending);

  const [open, setOpen] = useState(false);
  const [tipoPreview, setTipoPreview] = useState<"comparativo" | "cesta" | null>(null);
  const [classificacao, setClassificacao] = useState<{ tipo: string; motivo: string | null } | null>(null);
  // comparativo
  const [propostas, setPropostas] = useState<PropostaDraft[]>([]);
  // cesta
  const [fornecedorNome, setFornecedorNome] = useState("");
  const [itens, setItens] = useState<ItemDraft[]>([]);

  const salvando = salvarLote.isPending || save.isPending;
  const setLinha = (idx: number, patch: Partial<PropostaDraft>) =>
    setPropostas((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));

  const analisar = async (file: File | undefined) => {
    if (!file) return;
    setTipoPreview(null);
    setClassificacao(null);
    setPropostas([]);
    setItens([]);
    setFornecedorNome("");
    setOpen(true);
    try {
      const res = await importar.mutateAsync({ file, modo: "auto", contexto });
      setClassificacao(res.classificacao);
      if (res.modo === "cesta") {
        if (res.itens.length === 0) {
          toast.warning("Nenhum item reconhecido no orçamento", { description: "Adicione os itens à mão." });
          setOpen(false);
          return;
        }
        setFornecedorNome(res.fornecedor_nome ?? "");
        setItens(res.itens.map(toItemDraft));
        setTipoPreview("cesta");
      } else if (res.modo === "comparativo") {
        if (res.propostas.length === 0) {
          toast.warning("Nenhuma loja reconhecida no comparativo", { description: "Adicione as propostas à mão." });
          setOpen(false);
          return;
        }
        setPropostas(
          res.propostas.map((p) => ({
            fornecedor_nome: p.fornecedor_nome,
            quantidade: p.quantidade != null ? String(p.quantidade) : "",
            unidade: p.unidade ?? "",
            valor_a_vista: String(p.valor_a_vista),
            valor_parcelado: p.valor_parcelado != null ? String(p.valor_parcelado) : "",
            condicao: p.condicao_pagamento ?? "",
            confianca: p.confianca,
          }))
        );
        setTipoPreview("comparativo");
      } else {
        // item (raro no auto): trata como uma proposta simples de comparativo.
        setPropostas([
          {
            fornecedor_nome: res.fornecedor_nome ?? "",
            quantidade: "",
            unidade: "",
            valor_a_vista: String(res.valor_total),
            valor_parcelado: "",
            condicao: res.condicao_pagamento ?? "",
            confianca: 1,
          },
        ]);
        setTipoPreview("comparativo");
      }
    } catch (err) {
      toast.error("Não foi possível ler o orçamento", {
        description: err instanceof Error ? err.message : "Tente outro arquivo.",
      });
      setOpen(false);
    }
  };

  const confirmar = async () => {
    try {
      if (tipoPreview === "comparativo") {
        const validas = propostas.filter((p) => p.fornecedor_nome.trim());
        if (validas.length === 0) {
          toast.error("Informe ao menos um fornecedor");
          return;
        }
        const lote: PropostaComparativa[] = validas.map((p) => ({
          fornecedor_nome: p.fornecedor_nome.trim(),
          quantidade: p.quantidade ? Number(p.quantidade) : null,
          unidade: p.unidade.trim() || null,
          valor_a_vista: Number(p.valor_a_vista) || 0,
          valor_parcelado: p.valor_parcelado ? Number(p.valor_parcelado) : null,
          condicao_pagamento: p.condicao.trim() || null,
          confianca: p.confianca,
        }));
        await salvarLote.mutateAsync(lote);
        toast.success(`${lote.length} ${lote.length === 1 ? "proposta adicionada" : "propostas adicionadas"}`);
      } else {
        if (!fornecedorNome.trim()) {
          toast.error("Informe o nome do fornecedor");
          return;
        }
        const validos = itens.filter((it) => it.descricao.trim());
        if (validos.length === 0) {
          toast.error("A cesta precisa de ao menos um item");
          return;
        }
        const itensInput: PropostaItemInput[] = validos.map((it) => ({
          descricao: it.descricao.trim(),
          quantidade: it.quantidade ? Number(it.quantidade) : null,
          unidade: it.unidade.trim() || null,
          preco_unitario: it.preco_unitario ? Number(it.preco_unitario) : null,
          valor_total: Number(it.valor_total) || 0,
        }));
        const total = validos.reduce((s, it) => s + (Number(it.valor_total) || 0), 0);
        await save.mutateAsync({
          fornecedor_nome: fornecedorNome.trim(),
          fornecedor_id: null,
          valor: total,
          itens: itensInput,
        });
        toast.success("Proposta adicionada");
      }
      setOpen(false);
      setTipoPreview(null);
    } catch (e) {
      toast.error("Não foi possível salvar", { description: e instanceof Error ? e.message : "Tente novamente" });
    }
  };

  const fecha = () => {
    setOpen(false);
    setTipoPreview(null);
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT_ORCAMENTO}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void analisar(file);
        }}
      />
      <AreaDeSoltar
        accept={ACCEPT_ORCAMENTO}
        disabled={!podeEnviar || importar.isPending}
        aviso="Solte o orçamento para analisar"
        onArquivos={([a]) => void analisar(a)}
      >
        {children(
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={importar.isPending}>
            {importar.isPending ? <BusyMark className="mr-1.5 h-4 w-4" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
            Analisar orçamento (PDF)
          </Button>
        )}
      </AreaDeSoltar>

      <Dialog open={open} onOpenChange={(v) => !v && fecha()}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Analisar orçamento com IA</DialogTitle>
          </DialogHeader>

          {importar.isPending ? (
            <ImportStepper step={step} />
          ) : tipoPreview ? (
            <div className="max-h-[70dvh] space-y-4 overflow-y-auto pr-1">
              {classificacao && (
                <p className="rounded-md bg-brand/5 px-3 py-2 text-xs text-muted-foreground">
                  Detectei:{" "}
                  <span className="font-medium text-ink">
                    {tipoPreview === "comparativo" ? "comparação entre lojas" : "orçamento de um fornecedor"}
                  </span>
                  {classificacao.motivo ? ` — ${classificacao.motivo}` : ""}
                </p>
              )}

              {tipoPreview === "comparativo" ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    Uma proposta por loja, o preço à vista compara entre elas. A IA já revisou; linhas em amarelo são as
                    que ela ficou em dúvida, confira antes de confirmar.
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-muted-foreground">
                          <th className="pb-1 font-normal">Fornecedor</th>
                          <th className="pb-1 text-right font-normal">Qtd</th>
                          <th className="pb-1 font-normal">Un</th>
                          <th className="pb-1 text-right font-normal">À vista</th>
                          <th className="pb-1 text-right font-normal">Parcelado</th>
                          <th className="pb-1 font-normal">Condição</th>
                          <th className="pb-1" />
                        </tr>
                      </thead>
                      <tbody>
                        {propostas.map((p, idx) => {
                          const duvidoso = p.confianca < 0.6;
                          return (
                            <tr key={idx} className={duvidoso ? "bg-warning/5" : undefined}>
                              <td className="py-0.5 pr-1">
                                <div className="flex items-center gap-1">
                                  {duvidoso && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning-strong" />}
                                  <Input
                                    value={p.fornecedor_nome}
                                    onChange={(e) => setLinha(idx, { fornecedor_nome: e.target.value })}
                                    className="h-8"
                                  />
                                </div>
                              </td>
                              <td className="py-0.5 pr-1">
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.001"
                                  value={p.quantidade}
                                  onChange={(e) => setLinha(idx, { quantidade: e.target.value })}
                                  className="h-8 w-14 text-right"
                                />
                              </td>
                              <td className="py-0.5 pr-1">
                                <Input
                                  value={p.unidade}
                                  onChange={(e) => setLinha(idx, { unidade: e.target.value })}
                                  className="h-8 w-14"
                                  placeholder="un"
                                />
                              </td>
                              <td className="py-0.5 pr-1">
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={p.valor_a_vista}
                                  onChange={(e) => setLinha(idx, { valor_a_vista: e.target.value })}
                                  className="h-8 w-24 text-right"
                                />
                              </td>
                              <td className="py-0.5 pr-1">
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={p.valor_parcelado}
                                  onChange={(e) => setLinha(idx, { valor_parcelado: e.target.value })}
                                  className="h-8 w-24 text-right"
                                  placeholder="—"
                                />
                              </td>
                              <td className="py-0.5 pr-1">
                                <Input
                                  value={p.condicao}
                                  onChange={(e) => setLinha(idx, { condicao: e.target.value })}
                                  className="h-8 w-28"
                                  placeholder="—"
                                />
                              </td>
                              <td className="py-0.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  aria-label={`Remover ${p.fornecedor_nome || "linha"}`}
                                  onClick={() => setPropostas((prev) => prev.filter((_, i) => i !== idx))}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="cesta-forn">Fornecedor</Label>
                    <Input
                      id="cesta-forn"
                      value={fornecedorNome}
                      onChange={(e) => setFornecedorNome(e.target.value)}
                      placeholder="Nome do fornecedor"
                    />
                  </div>
                  <ItensEditor itens={itens} setItens={setItens} />
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Lendo o arquivo…</p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={fecha}>
              Cancelar
            </Button>
            <Button type="button" variant="brand" onClick={confirmar} disabled={!tipoPreview || salvando}>
              {salvando && <BusyMark className="mr-1.5 h-4 w-4" />}
              {tipoPreview === "cesta" ? "Adicionar proposta" : "Adicionar propostas"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
