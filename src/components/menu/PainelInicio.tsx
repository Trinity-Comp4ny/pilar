import { Link, NavLink, useLocation } from "react-router-dom";
import { Bot, CalendarDays, Clock, LayoutDashboard, Pin, PinOff, Sun, type LucideIcon } from "lucide-react";
import { IndicadorDeslizante } from "@/components/motion/IndicadorDeslizante";
import { iconePainel, itemPainel, TITULO_GRUPO } from "@/components/menu/estilos";
import { usePermissions } from "@/hooks/usePermissions";
import { useRecentes } from "@/hooks/useRecentes";
import { useRecentItems, type RecentItemInput } from "@/hooks/useRecentItems";
import { cn } from "@/lib/utils";
import { useParaResolver } from "@/pages/inicio/hoje/useParaResolver";

const LIMITE_RECENTES = 4;
/** Só registro que a pessoa reconhece pelo nome; lista e tela não entram. */
const ENTIDADES = ["projeto", "obra", "cliente", "proposta", "lead"];

/** Linha de atalho com o botão de fixar ou soltar. */
function Atalho({ item, fixado, onFixar }: { item: RecentItemInput; fixado: boolean; onFixar: () => void }) {
  const Icone = fixado ? PinOff : Pin;
  return (
    <div className="group flex items-center">
      <NavLink to={item.rota} title={item.label} className={cn(itemPainel(false), "min-w-0 flex-1")}>
        <span className="flex-1 truncate">{item.label}</span>
      </NavLink>
      <button
        type="button"
        onClick={onFixar}
        aria-label={`${fixado ? "Soltar" : "Fixar"} ${item.label}`}
        title={fixado ? "Soltar" : "Fixar"}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-control text-muted-foreground opacity-0 hover:bg-black/5 hover:text-ink focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100"
      >
        <Icone size={14} aria-hidden />
      </button>
    </div>
  );
}

/** Menu lateral do Início: as visões dele e os atalhos da própria pessoa. */
export function PainelInicio() {
  const { pathname, search } = useLocation();
  const { can } = usePermissions();
  const { itens, visivel } = useParaResolver();
  const { recentes } = useRecentes();
  const { favoritos, toggleFavorito, isFavorito } = useRecentItems();

  const empresa = pathname === "/inicio" && new URLSearchParams(search).get("aba") === "empresa";
  const paginas: { titulo: string; para: string; icone: LucideIcon; ativo: boolean; contador?: number }[] = [
    { titulo: "Hoje", para: "/inicio", icone: Sun, ativo: !empresa, contador: visivel ? itens.length : 0 },
    { titulo: "Empresa", para: "/inicio?aba=empresa", icone: LayoutDashboard, ativo: empresa },
    ...(can("meu_trabalho")
      ? [{ titulo: "Minha agenda", para: "/gestao/agenda", icone: CalendarDays, ativo: false }]
      : []),
    ...(can("ai_chat")
      ? [{ titulo: "Feito pela Pilar", para: "/agentes?aba=historico", icone: Bot, ativo: false }]
      : []),
  ];

  const fixados = favoritos();
  const abertos = recentes
    .filter((r) => ENTIDADES.includes(r.tipo))
    .map((r) => ({ tipo: r.tipo, id: r.rota.split("/").pop() ?? r.rota, label: r.label, rota: r.rota }))
    .filter((r) => !isFavorito(r))
    .slice(0, LIMITE_RECENTES);

  return (
    <nav aria-label="Menu do Início" className="relative isolate -mx-1 flex-1 overflow-y-auto px-1 scrollbar-none">
      <IndicadorDeslizante className="rounded-control bg-brand-soft" />
      <div className="space-y-px pb-2">
        {paginas.map(({ titulo, para, icone: Icone, ativo, contador }) => (
          <Link
            key={titulo}
            to={para}
            data-ativo={ativo}
            aria-current={ativo ? "page" : undefined}
            className={itemPainel(ativo)}
          >
            <Icone className={iconePainel(ativo)} />
            <span className="flex-1 truncate">{titulo}</span>
            {!!contador && <span className="text-[13px] tabular-nums text-muted-foreground">{contador}</span>}
          </Link>
        ))}
      </div>
      {fixados.length > 0 && (
        <div className="space-y-px pb-2">
          <p className={TITULO_GRUPO}>Fixados</p>
          {fixados.map((f) => (
            <Atalho key={`${f.tipo}-${f.id}`} item={f} fixado onFixar={() => toggleFavorito(f)} />
          ))}
        </div>
      )}
      {abertos.length > 0 && (
        <div className="space-y-px pb-2">
          <p className={cn(TITULO_GRUPO, "flex items-center gap-1.5")}>
            <Clock size={12} aria-hidden />
            Abertos há pouco
          </p>
          {abertos.map((a) => (
            <Atalho key={a.rota} item={a} fixado={false} onFixar={() => toggleFavorito(a)} />
          ))}
        </div>
      )}
    </nav>
  );
}
