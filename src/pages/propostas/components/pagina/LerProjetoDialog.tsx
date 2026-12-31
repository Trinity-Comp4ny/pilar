import { AreaDeSoltar } from "@/components/arquivo/AreaDeSoltar";
import { useId, useRef, useState } from "react";
import { FileUp, MapPin, Plus } from "lucide-react";
import { FormDialog } from "@/components/FormDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { somarAreas, type AmbienteConferido } from "@/lib/ambientesDoCliente";
import { formatDecimal } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLerPdfs } from "../../hooks/useProjetoLido";
import { lerNumero } from "../../lib/lerPranchas";
import {
  conferidos,
  construidaEscrita,
  faltaCompletar,
  paraRever,
  paraRevisao,
  type AmbienteNaRevisao,
} from "../../lib/projetoLido";
import { FolhaDoProjeto, type FolhaAberta } from "./FolhaDoProjeto";

const m2 = (n: number) => `${formatDecimal(n)} m²`;

function LinhaAmbiente({
  a,
  escolhido,
  onMudar,
  onMostrar,
}: {
  a: AmbienteNaRevisao;
  escolhido: boolean;
  onMudar: (parte: Partial<AmbienteNaRevisao>) => void;
  onMostrar: () => void;
}) {
  const [texto, setTexto] = useState(a.area === null ? "" : formatDecimal(a.area));
  const nome = a.nome || "ambiente novo";
  return (
    <li id={`amb-${a.id}`} className={cn("space-y-1 p-2", escolhido && "bg-brand/15")}>
      <div className="flex items-center gap-2">
        <Checkbox
          checked={a.entra}
          onCheckedChange={(v) => onMudar({ entra: v === true })}
          aria-label={`Incluir ${nome}`}
        />
        <Input
          value={a.nome}
          maxLength={80}
          placeholder="Ambiente"
          aria-label="Nome do ambiente"
          className="h-9 min-w-0 flex-1"
          onChange={(e) => onMudar({ nome: e.target.value })}
        />
        <Input
          value={texto}
          inputMode="decimal"
          placeholder="m²"
          aria-label={`Área de ${nome}, em m²`}
          className="h-9 w-20 text-right tabular-nums"
          onChange={(e) => {
            setTexto(e.target.value);
            const n = lerNumero(e.target.value.trim());
            onMudar({ area: n > 0 ? n : null });
          }}
        />
        {a.lugar ? (
          <Button type="button" variant="ghost" size="icon" aria-label={`Ver ${nome} na folha`} onClick={onMostrar}>
            <MapPin className="h-4 w-4" aria-hidden />
          </Button>
        ) : (
          <span className="w-9 shrink-0" />
        )}
      </div>
      {a.aviso && <p className="pl-6 text-xs text-muted-foreground">{a.aviso}</p>}
    </li>
  );
}

/** Ambientes e área escritos no PDF do cliente (SPEC 210). A pessoa confere antes de qualquer coisa mudar na proposta. */
export function LerProjetoDialog({
  gravados,
  areaAtual,
  onFechar,
  onUsar,
}: {
  gravados: AmbienteConferido[];
  areaAtual: number | undefined;
  onFechar: () => void;
  /** `area` nula: a pessoa quis manter a que já estava na proposta. */
  onUsar: (ambientes: AmbienteConferido[], area: number | null) => void;
}) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const { folhas, lendo, avisos, ler, desenhar } = useLerPdfs();
  const [lista, setLista] = useState<AmbienteNaRevisao[]>(() => paraRever(gravados));
  const [aberta, setAberta] = useState<FolhaAberta | null>(null);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [usarConstruida, setUsarConstruida] = useState(false);
  const [trocar, setTrocar] = useState(false);
  const novos = useRef(0);

  const prontos = conferidos(lista);
  const soma = somarAreas(prontos);
  const construida = construidaEscrita(folhas);
  const total = usarConstruida && construida ? construida : soma;
  const faltam = faltaCompletar(lista);
  const semTexto = folhas.filter((f) => !f.temTexto);
  const muda = !!areaAtual && areaAtual !== total;
  const vazio = lista.length === 0;

  const escolher = async (arquivos: File[]) => {
    if (arquivos.length === 0) return;
    const novas = await ler(arquivos);
    if (novas.length === 0) return;
    // Ler de novo substitui o que veio de leitura anterior; o que a pessoa já mexeu nesta janela fica.
    setLista((atual) => {
      const daJanela = atual.filter((a) => !a.id.startsWith("gravado|"));
      const repetidas = paraRevisao([...folhas, ...novas]).filter((a) => novas.some((n) => n.arquivo === a.arquivo));
      return [...daJanela, ...repetidas];
    });
    const comAmbiente = novas.find((f) => f.ambientes.length > 0) ?? novas[0];
    setAberta({ arquivo: comAmbiente.arquivo, folha: comAmbiente.folha });
  };

  const mostrar = (a: AmbienteNaRevisao) => {
    if (a.arquivo && a.folha) setAberta({ arquivo: a.arquivo, folha: a.folha });
    setEscolhido(a.id);
  };
  const daFolha = (alvo: string) => {
    setEscolhido(alvo);
    document.getElementById(`amb-${alvo}`)?.scrollIntoView?.({ block: "nearest" });
  };
  const acrescentar = () =>
    setLista((l) => [
      ...l,
      {
        id: `novo|${novos.current++}`,
        nome: "",
        area: null,
        entra: true,
        arquivo: null,
        folha: null,
        lugar: null,
        aviso: null,
      },
    ]);

  const botaoPdf = (
    <Button type="button" variant="outline" size="sm" disabled={!!lendo} onClick={() => campo.current?.click()}>
      <FileUp className="h-4 w-4" aria-hidden />
      {vazio && folhas.length === 0 ? "Escolher PDF" : "Ler outro PDF"}
    </Button>
  );

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      size="lg"
      title="Ler do projeto"
      description="Acha os ambientes e as áreas escritos no PDF do cliente. O arquivo fica no seu aparelho e não gasta créditos."
      submitLabel="Usar na proposta"
      submitDisabled={!!lendo || prontos.length === 0 || faltam > 0}
      onSubmit={() => onUsar(prontos, muda && !trocar ? null : total)}
    >
      <input
        ref={campo}
        type="file"
        accept="application/pdf"
        multiple
        className="hidden"
        aria-label="PDF do projeto"
        onChange={(e) => {
          void escolher([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />

      <AreaDeSoltar
        accept="application/pdf"
        multiple
        disabled={!!lendo}
        aviso="Solte o PDF para ler"
        onArquivos={(arquivos) => void escolher(arquivos)}
        className="space-y-4"
      >
        {lendo ? (
          <div className="space-y-3">
            <p role="status" className="text-sm">
              Lendo a folha {lendo.folha} de {lendo.total} · {lendo.arquivo}
            </p>
            <Esqueleto forma="lista" linhas={5} label="Lendo o projeto" />
          </div>
        ) : (
          <>
            {avisos.map((a) => (
              <p key={a} role="alert" className="text-sm text-danger-strong">
                {a}
              </p>
            ))}
            {semTexto.length > 0 && (
              <p role="status" className="text-sm text-muted-foreground">
                {semTexto.length === 1
                  ? `A folha ${semTexto[0].folha} de ${semTexto[0].arquivo} não tem texto para ler.`
                  : `${semTexto.length} folhas não têm texto para ler.`}{" "}
                Costuma ser folha escaneada. Digite os ambientes ou peça o PDF exportado do CAD.
              </p>
            )}

            {vazio ? (
              <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-4 text-sm">
                <p>
                  {folhas.length > 0 && semTexto.length < folhas.length
                    ? "Não achei ambiente com área escrita neste PDF."
                    : "Escolha ou arraste a planta de arquitetura em PDF. Você confere tudo antes de usar."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {botaoPdf}
                  {folhas.length > 0 && (
                    <Button type="button" variant="ghost" size="sm" onClick={acrescentar}>
                      <Plus className="h-4 w-4" aria-hidden />
                      Digitar ambiente
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className={cn("grid gap-4", aberta && "md:grid-cols-2")}>
                {aberta && (
                  <div className={cn("min-w-0", !escolhido && "max-md:hidden")}>
                    <FolhaDoProjeto
                      aberta={aberta}
                      ambientes={lista}
                      escolhido={escolhido}
                      onEscolher={daFolha}
                      onFechar={() => setEscolhido(null)}
                      desenhar={desenhar}
                    />
                  </div>
                )}
                <section aria-label="Ambientes" className="min-w-0 space-y-3">
                  <ul className="max-h-[42dvh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
                    {lista.map((a) => (
                      <LinhaAmbiente
                        key={a.id}
                        a={a}
                        escolhido={a.id === escolhido}
                        onMudar={(parte) => setLista((l) => l.map((o) => (o.id === a.id ? { ...o, ...parte } : o)))}
                        onMostrar={() => mostrar(a)}
                      />
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    {botaoPdf}
                    <Button type="button" variant="ghost" size="sm" onClick={acrescentar}>
                      <Plus className="h-4 w-4" aria-hidden />
                      Digitar ambiente
                    </Button>
                  </div>
                </section>
              </div>
            )}

            {!vazio && (
              <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
                {construida ? (
                  <fieldset className="space-y-1.5">
                    <legend className="mb-1.5 font-medium">Qual área usar</legend>
                    {[
                      { v: false, t: `Soma dos ${prontos.length} ambientes`, n: soma },
                      { v: true, t: "Área construída escrita no projeto, com paredes", n: construida },
                    ].map((o) => (
                      <label key={o.t} className="flex cursor-pointer items-center gap-2">
                        <input
                          type="radio"
                          name={`${id}base`}
                          className="accent-primary"
                          checked={usarConstruida === o.v}
                          onChange={() => setUsarConstruida(o.v)}
                        />
                        <span className="min-w-0 flex-1">{o.t}</span>
                        <span className="tabular-nums">{m2(o.n)}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <p className="flex justify-between gap-2 font-medium">
                    <span>
                      {prontos.length} {prontos.length === 1 ? "ambiente" : "ambientes"}
                    </span>
                    <span className="tabular-nums">{m2(soma)}</span>
                  </p>
                )}
                {construida !== null && soma > construida * 1.03 && (
                  <p className="text-warning-strong">
                    A soma passa da área construída escrita. Veja se algum ambiente entrou duas vezes.
                  </p>
                )}
                {faltam > 0 && (
                  <p className="text-warning-strong">Complete ou desmarque os ambientes sem nome ou sem área.</p>
                )}
                {muda && prontos.length > 0 && (
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox checked={trocar} onCheckedChange={(v) => setTrocar(v === true)} />
                    Trocar a área da proposta, de {m2(areaAtual)} para {m2(total)}
                  </label>
                )}
              </div>
            )}
          </>
        )}
      </AreaDeSoltar>
    </FormDialog>
  );
}
