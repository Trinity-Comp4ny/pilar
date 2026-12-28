import { WHATSAPP_SUPORTE_PILAR } from "@/lib/contatosPilar";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  ChevronRight,
  Compass,
  Handshake,
  Layers,
  Search,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { PilarPage } from "@/components/PilarPage";
import { EmptyState } from "@/components/EmptyState";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { abrirAgenteAjuda } from "@/lib/agenteAjudaEvento";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ARTIGOS, GRUPOS_AJUDA, type ArtigoAjuda, type GrupoAjuda } from "@/content/ajuda/indice";
import { artigosDaRota, buscarArtigos } from "@/lib/ajudaBusca";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { registrarPerguntaSemResposta } from "@/lib/ajudaLacunas";

function ListaArtigos({ artigos }: { artigos: ArtigoAjuda[] }) {
  return (
    <ul className="divide-y divide-black/5">
      {artigos.map((a) => (
        <li key={a.slug}>
          <Link
            to={`/ajuda/${a.slug}`}
            className="flex items-center justify-between gap-3 py-3 text-left transition-colors hover:text-ink-soft"
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink">{a.titulo}</span>
              <span className="block text-xs text-ink-muted">{a.resumo}</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-ink-muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const ICONE: Record<GrupoAjuda, LucideIcon> = {
  comecar: Compass,
  comercial: Handshake,
  projetos: Layers,
  financeiro: Wallet,
  equipe: Users,
};

/** Assunto com os artigos já à vista: são poucos por assunto, um clique a menos. */
function BlocoAssunto({ id, titulo, artigos }: { id: GrupoAjuda; titulo: string; artigos: ArtigoAjuda[] }) {
  const Icone = ICONE[id];
  if (artigos.length === 0) return null;
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-ink-soft">
            <Icone className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-ink">{titulo}</h2>
            <p className="text-xs text-ink-muted">{artigos.length === 1 ? "1 artigo" : `${artigos.length} artigos`}</p>
          </div>
        </div>
        <ul>
          {artigos.map((a) => (
            <li key={a.slug}>
              <Link
                to={`/ajuda/${a.slug}`}
                className="-mx-2 block rounded-md px-2 py-2 text-sm text-ink-soft transition-colors hover:bg-muted hover:text-ink"
              >
                {a.titulo}
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// Central de ajuda (SPEC 154): artigos por tarefa, com busca. `?tela=/rota` lista os da tela que
// mandou para cá (botão "?" do cabeçalho quando a tela tem mais de um artigo).
export default function Ajuda() {
  usePageTitle("Central de ajuda");
  const [params] = useSearchParams();
  const tela = params.get("tela");
  const [busca, setBusca] = useState("");
  const [feedbackAberto, setFeedbackAberto] = useState(false);

  const resultados = useMemo(() => buscarArtigos(busca), [busca]);
  const daTela = useMemo(() => (tela ? artigosDaRota(tela) : []), [tela]);

  // Busca que parou sem resultado vira pauta de artigo (SPEC 155). Espera a pessoa parar de digitar.
  const buscaParada = useDebouncedValue(busca.trim(), 1500);
  useEffect(() => {
    if (buscaParada.length >= 4 && buscarArtigos(buscaParada).length === 0) {
      void registrarPerguntaSemResposta(buscaParada, tela ?? "/ajuda", "central");
    }
  }, [buscaParada, tela]);

  return (
    <PilarPage title="Central de ajuda">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 px-5 py-8 text-center sm:py-10">
          <h2 className="text-xl font-semibold text-ink">Como podemos ajudar?</h2>
          <div className="relative w-full max-w-xl">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden
            />
            <Input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar na ajuda"
              aria-label="Buscar na ajuda"
              className="h-11 pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {busca.trim() ? (
        resultados.length > 0 ? (
          <Card>
            <CardContent className="py-1">
              <ListaArtigos artigos={resultados} />
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            icon={BookOpen}
            title="Nenhum artigo com esse termo"
            description="Tente outra palavra ou conte para a gente o que você procurava."
          />
        )
      ) : (
        <>
          {daTela.length > 0 && (
            <Card>
              <CardContent className="space-y-1 pt-4">
                <h2 className="text-sm font-semibold text-ink">Desta tela</h2>
                <ListaArtigos artigos={daTela} />
              </CardContent>
            </Card>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {GRUPOS_AJUDA.map((g) => (
              <BlocoAssunto key={g.id} id={g.id} titulo={g.label} artigos={ARTIGOS.filter((a) => a.grupo === g.id)} />
            ))}
          </div>
        </>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Não achou o que procurava?</h2>
            <p className="text-xs text-ink-muted">
              Pergunte no chat, fale com o suporte pelo WhatsApp ou mande um recado.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/meus-chamados">Meus feedbacks</Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFeedbackAberto(true)}>
              Enviar feedback
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={WHATSAPP_SUPORTE_PILAR} target="_blank" rel="noopener noreferrer">
                Falar pelo WhatsApp
              </a>
            </Button>
            <Button variant="brand" size="sm" onClick={abrirAgenteAjuda}>
              Perguntar no chat
            </Button>
          </div>
        </CardContent>
      </Card>
      <FeedbackDialog open={feedbackAberto} onOpenChange={setFeedbackAberto} />
    </PilarPage>
  );
}
