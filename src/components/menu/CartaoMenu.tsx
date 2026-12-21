import type { ReactNode } from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MoreHorizontal, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { useSettingsModal } from "@/contexts/SettingsModalContext";
import { useValoresOcultos } from "@/contexts/ValoresOcultosContext";
import { usePendenciasObras } from "@/hooks/usePendenciasObras";
import { usePermissions } from "@/hooks/usePermissions";
import { tokensParaCreditos } from "@/lib/creditos";
import { formatCurrency, formatNumber } from "@/lib/format";
import { useContasResumo } from "@/pages/financeiro/hooks/useContasCartoes";
import { usePainelGestao } from "@/pages/inicio/hooks/usePainelGestao";
import { useSaldoDeTokens } from "@/pages/obras/estimativa/useDescreverObra";
import {
  CARTAO_OPCOES,
  guardarCartao,
  lerCartao,
  opcoesPermitidas,
  prazoEmTexto,
  type CartaoId,
} from "@/components/menu/cartaoMenuLib";

const LINK =
  "font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-sm";

/** Número em destaque. `undefined` = carregando (guarda a altura), para o menu não pular. */
function Valor({ children }: { children: ReactNode }) {
  return <p className="h-6 truncate text-xl leading-6 tracking-tight text-ink tabular-nums">{children}</p>;
}

function Rodape({ texto, acao }: { texto: string; acao: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs text-muted-foreground">
      <span className="truncate">{texto}</span>
      <span className="shrink-0">{acao}</span>
    </div>
  );
}

function Creditos() {
  const { openSettings } = useSettingsModal();
  const { data: tokens, isPending } = useSaldoDeTokens();
  return (
    <>
      <Valor>{isPending ? "" : tokens == null ? "Sem saldo" : formatNumber(tokensParaCreditos(tokens), 0)}</Valor>
      <Rodape
        texto="Disponíveis"
        acao={
          <button type="button" className={LINK} onClick={() => openSettings("uso")}>
            Ver uso
          </button>
        }
      />
    </>
  );
}

function Caixa() {
  const { ocultos } = useValoresOcultos();
  const { data: contas, isPending, isError } = useContasResumo();
  const total = (contas ?? []).reduce((soma, c) => soma + Number(c.saldo_atual ?? 0), 0);
  const qtd = contas?.length ?? 0;
  return (
    <>
      <Valor>{isPending ? "" : isError ? "Indisponível" : ocultos ? "R$ ••••" : formatCurrency(total)}</Valor>
      <Rodape
        texto={qtd === 1 ? "1 conta" : `${qtd} contas`}
        acao={
          <Link to="/gestao/financeiro" className={LINK}>
            Abrir
          </Link>
        }
      />
    </>
  );
}

function Entrega() {
  const { data, isPending, isError } = usePainelGestao();
  const proxima = data?.projetos.prazos15Dias.find((p) => p.dias >= 0);
  if (!proxima)
    return (
      <p className="min-h-10 text-sm text-muted-foreground">
        {isPending ? "" : isError ? "Não foi possível carregar." : "Nada vence nos próximos 15 dias."}
      </p>
    );
  return (
    <>
      <div className="min-w-0 text-sm">
        <p className="truncate font-medium text-ink">{proxima.disciplina}</p>
        <p className="truncate text-muted-foreground">{proxima.projeto}</p>
      </div>
      <Rodape
        texto={prazoEmTexto(proxima.dias)}
        acao={
          <Link to={`/projetos/${proxima.projetoId}`} className={LINK}>
            Abrir
          </Link>
        }
      />
    </>
  );
}

function Obras() {
  const { data, isPending, isError } = usePendenciasObras();
  return (
    <>
      <Valor>{isPending ? "" : isError ? "Indisponível" : formatNumber(data?.total ?? 0, 0)}</Valor>
      <Rodape
        texto="Arquivos para revisar"
        acao={
          <Link to="/obras" className={LINK}>
            Abrir
          </Link>
        }
      />
    </>
  );
}

const CONTEUDO: Record<Exclude<CartaoId, "nenhum">, () => ReactNode> = {
  creditos: Creditos,
  caixa: Caixa,
  entrega: Entrega,
  obras: Obras,
};

/**
 * Cartão do rodapé do menu: cada pessoa escolhe o que ver ali. Só o cartão escolhido monta,
 * então só ele consulta o banco. A opção sem permissão nem aparece na lista.
 */
export function CartaoMenu() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const usuarioId = user?.id ?? "anonimo";
  const [escolha, setEscolha] = useState<CartaoId>(() => lerCartao(usuarioId));
  const permitidas = opcoesPermitidas((f) => can(f));
  // Perdeu a permissão do que tinha escolhido: volta ao padrão, sem apagar a escolha.
  const atual = permitidas.some((o) => o.id === escolha) ? escolha : "creditos";

  const escolher = (valor: string) => {
    const nova = valor as CartaoId;
    setEscolha(nova);
    guardarCartao(usuarioId, nova);
  };

  const menu = (gatilho: ReactNode) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{gatilho}</DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" className="min-w-[210px]">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Mostrar neste cartão
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={atual} onValueChange={escolher}>
          {permitidas.map((o) => (
            <DropdownMenuRadioItem key={o.id} value={o.id}>
              {o.nome}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  if (atual === "nenhum") {
    return menu(
      <button
        type="button"
        className="flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-sm text-muted-foreground transition-colors hover:bg-black/5 hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus size={18} aria-hidden />
        Adicionar cartão
      </button>
    );
  }

  const Conteudo = CONTEUDO[atual];
  return (
    <section
      aria-label={CARTAO_OPCOES.find((o) => o.id === atual)?.nome}
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface-card px-3 pb-2.5 pt-2 [@media(max-height:640px)]:hidden"
    >
      <div className="flex h-6 items-center justify-between text-[13px] text-muted-foreground">
        {CARTAO_OPCOES.find((o) => o.id === atual)?.nome}
        {menu(
          <button
            type="button"
            aria-label="Escolher o que aparece aqui"
            title="Escolher o que aparece aqui"
            className="-mr-1.5 grid h-6 w-6 place-items-center rounded-tag transition-colors hover:bg-black/5 hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal size={16} aria-hidden />
          </button>
        )}
      </div>
      <Conteudo />
    </section>
  );
}
