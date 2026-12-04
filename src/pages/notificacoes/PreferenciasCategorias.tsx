import { useMemo } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  CATEGORIAS,
  rotuloCategoria,
  iconeCategoria,
  emailPadraoCategoria,
  pushPadraoCategoria,
  type CategoriaNotificacao,
} from "@/lib/notificacoes";
import {
  useNotificacaoPreferencias,
  useSetPreferenciaInApp,
  useSetPreferenciaEmail,
  useSetPreferenciaPush,
} from "@/pages/notificacoes/hooks/useNotificacaoPreferencias";

/**
 * Grade de preferências por categoria e canal: no app (sino), e-mail e
 * aparelho (notificação do sistema). Usada no diálogo do sino e no painel
 * Notificações de Configurações. Sem escolha, vale o padrão de cada canal.
 */
export function PreferenciasCategorias({ comAparelho = true }: { comAparelho?: boolean }) {
  const { data: prefs = [] } = useNotificacaoPreferencias();
  const setInApp = useSetPreferenciaInApp();
  const setEmail = useSetPreferenciaEmail();
  const setPush = useSetPreferenciaPush();

  const porCategoria = useMemo(() => {
    const m = new Map<string, { inApp: boolean; email: boolean | null; push: boolean | null }>();
    for (const p of prefs) m.set(p.categoria, { inApp: p.in_app, email: p.email, push: p.push });
    return m;
  }, [prefs]);

  const estaLigada = (c: CategoriaNotificacao) => porCategoria.get(c)?.inApp ?? true;
  const emailLigado = (c: CategoriaNotificacao) => porCategoria.get(c)?.email ?? emailPadraoCategoria(c);
  const pushLigado = (c: CategoriaNotificacao) => porCategoria.get(c)?.push ?? pushPadraoCategoria(c);
  const pendente = setInApp.isPending || setEmail.isPending || setPush.isPending;

  const rotuloColuna = "text-center text-2xs font-medium uppercase tracking-wide text-muted-foreground";

  return (
    <div
      className={
        comAparelho
          ? "grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-5 gap-y-1"
          : "grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-1"
      }
    >
      <span />
      <span className={rotuloColuna}>No app</span>
      <span className={rotuloColuna}>E-mail</span>
      {comAparelho && <span className={rotuloColuna}>Aparelho</span>}

      {CATEGORIAS.map((c) => {
        const Icon = iconeCategoria(c);
        const ligada = estaLigada(c);
        return (
          <div key={c} className="contents">
            <Label htmlFor={`pref-${c}`} className="flex items-center gap-2 py-2 text-sm font-normal text-ink">
              <Icon className="h-4 w-4 text-muted-foreground" />
              {rotuloCategoria(c)}
            </Label>
            <div className="flex justify-center">
              <Switch
                id={`pref-${c}`}
                checked={ligada}
                disabled={pendente}
                onCheckedChange={(v) => setInApp.mutate({ categoria: c, inApp: v })}
              />
            </div>
            <div className="flex justify-center">
              <Switch
                id={`pref-email-${c}`}
                checked={emailLigado(c)}
                disabled={pendente}
                aria-label={`E-mail: ${rotuloCategoria(c)}`}
                onCheckedChange={(v) => setEmail.mutate({ categoria: c, email: v })}
              />
            </div>
            {comAparelho && (
              <div className="flex justify-center">
                <Switch
                  id={`pref-push-${c}`}
                  // Desligou no sino, não gera nada: o aparelho também não recebe.
                  checked={ligada && pushLigado(c)}
                  disabled={pendente || !ligada}
                  aria-label={`Aparelho: ${rotuloCategoria(c)}`}
                  onCheckedChange={(v) => setPush.mutate({ categoria: c, push: v })}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
