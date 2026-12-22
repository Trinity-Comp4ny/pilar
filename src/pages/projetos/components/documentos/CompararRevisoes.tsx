import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { ArrowLeft, Columns2, FileUp, Layers, Minus, Plus, X } from "lucide-react";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  useFolhas,
  usePdfDaVersao,
  type CoresDaComparacao,
  type EstadoDoPdf,
} from "@/pages/projetos/hooks/useFolhasDasVersoes";
import { lugarNaFolha, parInicial, type Cor } from "@/pages/projetos/lib/compararRevisoes";
import { origem, type Documento, type VersaoDocumento } from "@/pages/projetos/lib/documentos";
import { ApontamentoDialog } from "../coordenacao/ApontamentoDialog";

type Modo = "sobrepor" | "lado";
const MODOS: ViewOption<Modo>[] = [
  { value: "sobrepor", label: "Sobrepor", icon: Layers },
  { value: "lado", label: "Lado a lado", icon: Columns2 },
];
const ZOOMS = [1, 1.5, 2, 3, 4];

interface Marca {
  id: number;
  x: number;
  y: number;
  folha: number;
  texto: string;
  virouApontamento?: boolean;
}

interface Props {
  projetoId: string;
  documento: Documento;
  disciplinas: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  canEdit: boolean;
  onVoltar: () => void;
}

/** Cor de uma classe do tema em RGB: o canvas não lê token de CSS. */
function corDaClasse(classe: string): Cor {
  const amostra = document.createElement("span");
  amostra.className = classe;
  document.body.appendChild(amostra);
  const ctx = document.createElement("canvas").getContext("2d");
  const cor = getComputedStyle(amostra).color;
  amostra.remove();
  if (!ctx) return [0, 0, 0];
  // Papel branco embaixo: cor com transparência vira o tom que a pessoa vê.
  for (const tinta of ["white", cor]) {
    ctx.fillStyle = tinta;
    ctx.fillRect(0, 0, 1, 1);
  }
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}
const coresDoTema = (): CoresDaComparacao => ({
  igual: corDaClasse("text-black/40"),
  saiu: corDaClasse("text-danger-mid"),
  entrou: corDaClasse("text-info-strong"),
});

/** Copia a folha pronta para a tela. */
function Desenho({ fonte, rotulo }: { fonte: HTMLCanvasElement; rotulo: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = fonte.width;
    c.height = fonte.height;
    c.getContext("2d")?.drawImage(fonte, 0, 0);
  }, [fonte]);
  return <canvas ref={ref} role="img" aria-label={rotulo} className="block w-full bg-white" />;
}

/** Sem o PDF ao alcance, a pessoa escolhe o arquivo no aparelho. */
function EscolherPdf({
  versao,
  estado,
  onEscolher,
}: {
  versao: VersaoDocumento;
  estado: Extract<EstadoDoPdf, { fase: "falta" }>;
  onEscolher: (f: File) => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed p-4 text-sm">
      <p className="font-medium">Escolha o PDF da {versao.revisao}</p>
      <p className="text-muted-foreground">
        {estado.motivo ?? `Esta versão está em ${origem(versao.url)}. Baixe o PDF de lá e escolha aqui.`} O arquivo fica
        só neste aparelho.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => campo.current?.click()}>
          <FileUp className="h-4 w-4" aria-hidden />
          Escolher PDF
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <a href={versao.url} target="_blank" rel="noopener noreferrer">
            Abrir em {origem(versao.url)}
          </a>
        </Button>
      </div>
      <input
        ref={campo}
        type="file"
        accept="application/pdf"
        className="hidden"
        aria-label={`PDF da ${versao.revisao}`}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onEscolher(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Duas versões do mesmo documento, sobrepostas ou lado a lado. Quem marca a mudança é a pessoa (SPEC 208). */
export function CompararRevisoes({ projetoId, documento: d, disciplinas, pessoas, canEdit, onVoltar }: Props) {
  const id = useId();
  const versoes = d.documento_versoes;
  const [par, setPar] = useState(() => {
    const p = parInicial(d);
    return { antes: p?.antes.id ?? versoes[0].id, depois: p?.depois.id ?? versoes[0].id };
  });
  const achar = (vid: string) => versoes.find((v) => v.id === vid) ?? versoes[0];
  const vAntes = achar(par.antes);
  const vDepois = achar(par.depois);

  const [escolhidos, setEscolhidos] = useState<Record<string, File>>({});
  const pdfAntes = usePdfDaVersao(vAntes, escolhidos[vAntes.id]);
  const pdfDepois = usePdfDaVersao(vDepois, escolhidos[vDepois.id]);
  const [cores] = useState(coresDoTema);
  const [folha, setFolha] = useState(1);
  const { folhas, desenhando, erro } = useFolhas(pdfAntes, pdfDepois, folha, cores);

  const [modoEscolhido, setModo] = useState<Modo>("sobrepor");
  const [zoom, setZoom] = useState(1);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [apontando, setApontando] = useState<Marca | null>(null);
  const areas = useRef<Record<string, HTMLDivElement | null>>({});

  const total = Math.max(
    pdfAntes.fase === "pronto" ? pdfAntes.pdf.numPages : 0,
    pdfDepois.fase === "pronto" ? pdfDepois.pdf.numPages : 0
  );
  const modo: Modo = folhas && !folhas.sobreposta ? "lado" : modoEscolhido;
  const daFolha = marcas.filter((m) => m.folha === folha);
  const numero = (m: Marca) => marcas.indexOf(m) + 1;

  const trocarPar = (parte: Partial<typeof par>) => {
    setPar((p) => ({ ...p, ...parte }));
    setFolha(1);
    // A marca vale para o par em que foi feita.
    setMarcas([]);
  };

  const marcar = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Pelo teclado o clique não tem posição: marca o centro da folha.
    const peloTeclado = e.detail === 0;
    const x = peloTeclado ? 0.5 : (e.clientX - r.left) / r.width;
    const y = peloTeclado ? 0.5 : (e.clientY - r.top) / r.height;
    setMarcas((m) => [...m, { id: Math.max(0, ...m.map((k) => k.id)) + 1, x, y, folha, texto: "" }]);
  };

  // Lado a lado, as duas folhas andam juntas.
  const acompanhar = (de: string) => {
    const origemDaRolagem = areas.current[de];
    for (const [nome, el] of Object.entries(areas.current)) {
      if (nome === de || !el || !origemDaRolagem) continue;
      if (Math.abs(el.scrollTop - origemDaRolagem.scrollTop) > 1) el.scrollTop = origemDaRolagem.scrollTop;
      if (Math.abs(el.scrollLeft - origemDaRolagem.scrollLeft) > 1) el.scrollLeft = origemDaRolagem.scrollLeft;
    }
  };

  const quadro = (nome: string, titulo: string, fonte: HTMLCanvasElement | undefined) => (
    <figure key={nome} className="min-w-0">
      {modo === "lado" && <figcaption className="pb-1.5 text-sm font-medium">{titulo}</figcaption>}
      <div
        ref={(el) => {
          areas.current[nome] = el;
        }}
        onScroll={() => acompanhar(nome)}
        className={cn("overflow-auto rounded-lg border bg-muted", modo === "lado" ? "max-h-[60dvh]" : "max-h-[72dvh]")}
      >
        {fonte ? (
          <div className="relative" style={{ width: `${zoom * 100}%` }}>
            <Desenho fonte={fonte} rotulo={`Folha ${folha}, ${titulo}`} />
            {canEdit && (
              <button
                type="button"
                aria-label={`Marcar mudança na folha, ${titulo}`}
                onClick={marcar}
                className="absolute inset-0 cursor-crosshair focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              />
            )}
            {daFolha.map((m) => (
              <span
                key={m.id}
                aria-hidden
                style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
                className="pointer-events-none absolute grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink text-xs font-medium text-white ring-2 ring-white"
              >
                {numero(m)}
              </span>
            ))}
          </div>
        ) : (
          <p className="p-6 text-sm text-muted-foreground">Esta versão não tem a folha {folha}.</p>
        )}
      </div>
    </figure>
  );

  const seletor = (qual: "antes" | "depois", rotulo: string) => (
    <Select value={par[qual]} onValueChange={(v) => trocarPar({ [qual]: v })}>
      <SelectTrigger aria-label={rotulo} className="h-9 w-auto min-w-24">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {versoes.map((v) => (
          <SelectItem key={v.id} value={v.id} disabled={v.id === par[qual === "antes" ? "depois" : "antes"]}>
            {v.revisao}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const faltam = [
    { v: vAntes, estado: pdfAntes },
    { v: vDepois, estado: pdfDepois },
  ].flatMap(({ v, estado }) => (estado.fase === "falta" ? [{ v, estado }] : []));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onVoltar}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Documentos
        </Button>
        <h2 className="mr-auto min-w-0 truncate text-sm font-medium">
          {d.codigo} · {d.titulo}
        </h2>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {seletor("antes", "Versão de antes")}
          com
          {seletor("depois", "Versão de depois")}
        </div>
      </div>

      {faltam.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {faltam.map(({ v, estado }) => (
            <EscolherPdf
              key={v.id}
              versao={v}
              estado={estado}
              onEscolher={(f) => setEscolhidos((e) => ({ ...e, [v.id]: f }))}
            />
          ))}
        </div>
      ) : erro ? (
        <p role="alert" className="text-sm text-danger-strong">
          Não deu para desenhar esta folha. Escolha outra ou abra o arquivo na origem.
        </p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <ViewSwitcher
                options={folhas && !folhas.sobreposta ? MODOS.slice(1) : MODOS}
                value={modo}
                onChange={setModo}
                ariaLabel="Como comparar"
              />
              {total > 1 && (
                <Select value={String(folha)} onValueChange={(v) => setFolha(Number(v))}>
                  <SelectTrigger aria-label="Folha" className="h-9 w-auto min-w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: total }, (_, i) => (
                      <SelectItem key={i} value={String(i + 1)}>
                        Folha {i + 1} de {total}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <div className="ml-auto flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9"
                  aria-label="Diminuir"
                  disabled={zoom === ZOOMS[0]}
                  onClick={() => setZoom((z) => ZOOMS[ZOOMS.indexOf(z) - 1] ?? z)}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-12 text-center text-sm tabular-nums">{zoom * 100}%</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9"
                  aria-label="Aumentar"
                  disabled={zoom === ZOOMS[ZOOMS.length - 1]}
                  onClick={() => setZoom((z) => ZOOMS[ZOOMS.indexOf(z) + 1] ?? z)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {!folhas || desenhando ? (
              <Esqueleto forma="detalhe" label="Lendo as duas versões" />
            ) : (
              <>
                {modo === "sobrepor" ? (
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
                    <li className="flex items-center gap-1.5">
                      <span aria-hidden className="h-0.5 w-4 bg-current text-danger-mid" />
                      Só na {vAntes.revisao} (saiu)
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span aria-hidden className="h-0.5 w-4 bg-current text-info-strong" />
                      Só na {vDepois.revisao} (entrou)
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span aria-hidden className="h-0.5 w-4 bg-current text-black/40" />
                      Igual nas duas
                    </li>
                  </ul>
                ) : (
                  !folhas.sobreposta &&
                  folhas.antes &&
                  folhas.depois && (
                    <p className="text-xs text-muted-foreground">
                      As folhas têm formatos diferentes, então não dá para sobrepor.
                    </p>
                  )
                )}
                {!folhas.mudou && (
                  <p role="status" className="text-sm">
                    O desenho desta folha é igual nas duas versões.
                  </p>
                )}
                {modo === "sobrepor" ? (
                  quadro("sobreposta", `${vAntes.revisao} e ${vDepois.revisao} sobrepostas`, folhas.sobreposta)
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {quadro("antes", vAntes.revisao, folhas.antes)}
                    {quadro("depois", vDepois.revisao, folhas.depois)}
                  </div>
                )}
              </>
            )}
          </div>

          {canEdit && (
            <Card className="p-4">
              <h3 className="text-sm font-medium">Mudanças marcadas</h3>
              <p className="pt-0.5 text-xs text-muted-foreground">
                Toque na folha para marcar. A Pilar mostra a diferença; quem diz se está certa é você.
              </p>
              <ol className="divide-y">
                {marcas.map((m) => (
                  <li key={m.id} className="space-y-2 py-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-ink font-medium text-white">
                        {numero(m)}
                      </span>
                      Folha {m.folha}, {lugarNaFolha(m.x, m.y)}
                      {!m.virouApontamento && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="ml-auto h-8 w-8"
                          aria-label={`Tirar a marca ${numero(m)}`}
                          onClick={() => setMarcas((l) => l.filter((k) => k.id !== m.id))}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    {m.virouApontamento ? (
                      <p className="text-sm">
                        {m.texto} <span className="text-muted-foreground">Apontamento criado.</span>
                      </p>
                    ) : (
                      <>
                        <Input
                          id={`${id}${m.id}`}
                          aria-label={`O que mudou na marca ${numero(m)}`}
                          placeholder="O que mudou aqui?"
                          maxLength={200}
                          value={m.texto}
                          onChange={(e) =>
                            setMarcas((l) => l.map((k) => (k.id === m.id ? { ...k, texto: e.target.value } : k)))
                          }
                        />
                        <Button variant="outline" size="sm" disabled={!m.texto.trim()} onClick={() => setApontando(m)}>
                          Criar apontamento
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ol>
              {marcas.some((m) => !m.virouApontamento) && (
                <p className="border-t pt-3 text-xs text-muted-foreground">
                  Marca sem apontamento some ao sair desta tela.
                </p>
              )}
            </Card>
          )}
        </div>
      )}

      {apontando && (
        <ApontamentoDialog
          projetoId={projetoId}
          disciplinas={disciplinas}
          pessoas={pessoas}
          inicial={{
            titulo: apontando.texto.trim(),
            categoria: "definicao",
            documento_versao_id: vDepois.id,
            disciplinas: d.disciplina_id ? [d.disciplina_id] : [],
            evidencia: `${d.codigo}, ${vAntes.revisao} comparada com ${vDepois.revisao}, folha ${apontando.folha}, ${lugarNaFolha(apontando.x, apontando.y)}`,
          }}
          onSalvo={(titulo) =>
            setMarcas((l) =>
              l.map((k) => (k.id === apontando.id ? { ...k, texto: titulo, virouApontamento: true } : k))
            )
          }
          onFechar={() => setApontando(null)}
        />
      )}
    </div>
  );
}
