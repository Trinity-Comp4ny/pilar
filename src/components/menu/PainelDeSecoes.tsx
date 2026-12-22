import { Link, type To } from "react-router-dom";
import { IconArrowLeft, type Icon } from "@tabler/icons-react";
import { iconePainel, itemPainel, TITULO_GRUPO } from "@/components/menu/estilos";
import { PainelDaPagina } from "@/components/menu/PainelDaPagina";
import { IndicadorDeslizante } from "@/components/motion/IndicadorDeslizante";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

export interface SecaoDoPainel {
  id: string;
  rotulo: string;
  icone: Icon;
}

export interface GrupoDeSecoes {
  titulo: string | null;
  secoes: SecaoDoPainel[];
}

interface Voltar {
  to: string;
  rotulo: string;
}

function LinkVoltar({ to, rotulo }: Voltar) {
  return (
    <Link to={to} className={itemPainel(false)}>
      <IconArrowLeft className={iconePainel(false)} />
      {rotulo}
    </Link>
  );
}

interface PainelDeSecoesProps {
  voltar: Voltar;
  nome: string;
  subtitulo?: string;
  /** Andamento, de 0 a 100. */
  progresso: number;
  rotuloProgresso: string;
  rotuloSecoes: string;
  grupos: GrupoDeSecoes[];
  secaoAtiva: string;
  /** Seções que a pessoa não pode abrir. Grupo sem nenhuma seção também some. */
  oculta?: (id: string) => boolean;
  contadores?: Record<string, number | undefined>;
  enderecoDe: (id: string) => To;
  onAbrir?: (id: string) => void;
}

/**
 * Menu do item aberto (projeto, obra) no painel lateral: quem é, quanto andou e as seções dele.
 * Com o painel recolhido ou no celular, a página mostra as mesmas seções em `SectionTabs`.
 */
export function PainelDeSecoes({
  voltar,
  nome,
  subtitulo,
  progresso,
  rotuloProgresso,
  rotuloSecoes,
  grupos,
  secaoAtiva,
  oculta,
  contadores = {},
  enderecoDe,
  onAbrir,
}: PainelDeSecoesProps) {
  const pct = Math.round(progresso);
  const visiveis = grupos
    .map((g) => ({ ...g, secoes: g.secoes.filter(({ id }) => !oculta?.(id)) }))
    .filter((g) => g.secoes.length > 0);
  return (
    <PainelDaPagina>
      <LinkVoltar {...voltar} />
      <div className="px-2.5 pb-3 pt-2">
        <p className="line-clamp-2 text-sm font-medium text-ink" title={nome}>
          {nome}
        </p>
        {subtitulo && <p className="truncate text-[13px] text-muted-foreground">{subtitulo}</p>}
        <div className="mt-2.5 flex items-center gap-2.5">
          <Progress value={pct} aria-label={rotuloProgresso} className="h-1.5 flex-1 bg-black/5" />
          <span className="text-[13px] tabular-nums text-muted-foreground">{pct}%</span>
        </div>
      </div>
      <nav aria-label={rotuloSecoes} className="relative isolate">
        <IndicadorDeslizante className="rounded-control bg-brand-soft" />
        {visiveis.map(({ titulo, secoes }) => (
          <div key={titulo ?? "inicio"} className="space-y-px pb-2">
            {titulo && <p className={TITULO_GRUPO}>{titulo}</p>}
            {secoes.map(({ id, rotulo, icone: Icone }) => {
              const ativa = id === secaoAtiva;
              const total = contadores[id] ?? 0;
              return (
                <Link
                  key={id}
                  to={enderecoDe(id)}
                  replace
                  onClick={() => onAbrir?.(id)}
                  data-ativo={ativa}
                  aria-current={ativa ? "page" : undefined}
                  className={itemPainel(ativa)}
                >
                  <Icone className={iconePainel(ativa)} />
                  <span className="flex-1 truncate">{rotulo}</span>
                  {total > 0 && <span className="text-[13px] tabular-nums text-muted-foreground">{total}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </PainelDaPagina>
  );
}

/** Enquanto o item carrega: segura o lugar para o menu do módulo não piscar antes. */
export function PainelDeSecoesCarregando({ voltar }: { voltar: Voltar }) {
  return (
    <PainelDaPagina>
      <LinkVoltar {...voltar} />
      <div className="space-y-2 px-2.5 pt-2" aria-hidden>
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-1.5 w-full" />
      </div>
    </PainelDaPagina>
  );
}
