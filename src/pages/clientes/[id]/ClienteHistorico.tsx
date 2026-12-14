import { useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, FileText, FolderOpen, Globe, HardHat, type LucideIcon } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import type { ProjetoResumo, PropostaResumo } from "@/pages/clientes/hooks/useClienteDetalhe";
import type { AcessoPortalResumo, ObraResumo, RecebivelResumo } from "@/pages/clientes/hooks/useClienteRelacao";
import { IconeCaixa, LINHA, Parcela, Secao } from "./Secao";
import { linkDoLancamento } from "@/pages/financeiro/hooks/useAbrirLancamentoPelaUrl";

type Tipo = "portal" | "proposta" | "financeiro" | "projeto";

interface Evento {
  id: string;
  em: string; // ISO ou yyyy-mm-dd
  tipo: Tipo;
  texto: string;
  detalhe?: string;
  futuro?: boolean;
  parcela?: string;
  /** Destino do item (hoje só o financeiro tem link direto). */
  para?: string;
}

const ICONE: Record<Tipo | "obra", LucideIcon> = {
  portal: Globe,
  proposta: FileText,
  financeiro: Banknote,
  projeto: FolderOpen,
  obra: HardHat,
};

const FILTROS: { id: Tipo | "todos"; label: string }[] = [
  { id: "todos", label: "Tudo" },
  { id: "financeiro", label: "Financeiro" },
  { id: "proposta", label: "Propostas" },
  { id: "projeto", label: "Projetos e obras" },
  { id: "portal", label: "Portal" },
];

interface Props {
  projetos: ProjetoResumo[];
  propostas: PropostaResumo[];
  obras: ObraResumo[];
  recebiveis: RecebivelResumo[];
  acessos: AcessoPortalResumo[];
}

/** Tudo o que aconteceu com o cliente, do mais novo para o mais antigo, com filtro por assunto. */
export function ClienteHistorico({ projetos, propostas, obras, recebiveis, acessos }: Props) {
  const dinheiro = useMoneyMask();
  const [filtro, setFiltro] = useState<Tipo | "todos">("todos");
  const hoje = new Date().toISOString().slice(0, 10);

  const eventos: (Evento & { icone?: LucideIcon })[] = [];
  for (const a of acessos) {
    const quem = a.email ?? a.nome;
    if (a.criadoEm)
      eventos.push({ id: `pc-${quem}`, em: a.criadoEm, tipo: "portal", texto: `Acesso ao portal criado para ${quem}` });
    if (a.ultimoAcesso)
      eventos.push({ id: `pa-${quem}`, em: a.ultimoAcesso, tipo: "portal", texto: `${quem} entrou no portal` });
  }
  for (const p of propostas) {
    if (p.created_at)
      eventos.push({
        id: `pr-${p.id}`,
        em: p.created_at,
        tipo: "proposta",
        texto: `Proposta "${p.titulo}" criada`,
        detalhe: [p.codigo, p.valor_proposto != null ? dinheiro(p.valor_proposto, { decimals: 0 }) : null]
          .filter(Boolean)
          .join(" · "),
      });
  }
  for (const r of recebiveis) {
    const nome = r.descricao ?? "Parcela";
    const valor = dinheiro(r.valor, { decimals: 0 });
    if (r.recebido && r.recebidoEm)
      eventos.push({
        id: `rr-${r.id}`,
        em: r.recebidoEm,
        tipo: "financeiro",
        texto: `Recebido ${valor}`,
        detalhe: nome,
        parcela: r.parcela,
        para: linkDoLancamento(r.id),
      });
    else if (r.vencimento)
      eventos.push({
        id: `rv-${r.id}`,
        em: r.vencimento,
        tipo: "financeiro",
        texto: r.vencimento < hoje ? `Atrasada: ${valor}` : `Vence ${valor}`,
        detalhe: nome,
        parcela: r.parcela,
        para: linkDoLancamento(r.id),
        futuro: r.vencimento >= hoje,
      });
  }
  for (const p of projetos) {
    if (p.data_inicio)
      eventos.push({ id: `pi-${p.id}`, em: p.data_inicio, tipo: "projeto", texto: `Projeto "${p.nome}" iniciado` });
    if (p.data_final)
      eventos.push({ id: `pf-${p.id}`, em: p.data_final, tipo: "projeto", texto: `Projeto "${p.nome}" concluído` });
  }
  for (const o of obras) {
    if (o.created_at)
      eventos.push({
        id: `ob-${o.id}`,
        em: o.created_at,
        tipo: "projeto",
        texto: `Obra "${o.nome}" criada`,
        icone: HardHat,
      });
  }

  const visiveis = eventos
    .filter((e) => filtro === "todos" || e.tipo === filtro)
    .sort((a, b) => (a.em < b.em ? 1 : -1));

  const grupos = new Map<string, typeof visiveis>();
  for (const e of visiveis) {
    const chave = e.futuro ? "Próximos" : format(new Date(e.em), "MMMM 'de' yyyy", { locale: ptBR });
    grupos.set(chave, [...(grupos.get(chave) ?? []), e]);
  }
  // "Próximos" vem primeiro e do mais perto para o mais longe.
  const ordenados = [...grupos.entries()].sort(([a], [b]) => (a === "Próximos" ? -1 : b === "Próximos" ? 1 : 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar histórico">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filtro === f.id}
            onClick={() => setFiltro(f.id)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm transition-colors",
              filtro === f.id ? "border-ink bg-brand-soft text-ink" : "border-border text-ink-soft hover:border-ink/30"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {ordenados.length === 0 ? (
        <Secao titulo="Histórico">
          <p className="py-2 text-sm text-muted-foreground">Nada registrado ainda para este assunto.</p>
        </Secao>
      ) : (
        ordenados.map(([mes, lista]) => (
          <Secao key={mes} titulo={mes === "Próximos" ? mes : mes.charAt(0).toUpperCase() + mes.slice(1)}>
            <ul className="space-y-0.5">
              {(mes === "Próximos" ? [...lista].reverse() : lista).map((e) => {
                const Icone = e.icone ?? ICONE[e.tipo];
                const conteudo = (
                  <>
                    <IconeCaixa>
                      <Icone className="h-4 w-4" />
                    </IconeCaixa>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm">
                        <span className="min-w-0">{e.texto}</span>
                        {e.parcela && <Parcela valor={e.parcela} />}
                      </p>
                      {e.detalhe && <p className="truncate text-xs text-muted-foreground">{e.detalhe}</p>}
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatDate(e.em.slice(0, 10))}
                    </span>
                  </>
                );
                return (
                  <li key={e.id}>
                    {e.para ? (
                      <Link to={e.para} className={LINHA}>
                        {conteudo}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 py-2.5">{conteudo}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Secao>
        ))
      )}
    </div>
  );
}
