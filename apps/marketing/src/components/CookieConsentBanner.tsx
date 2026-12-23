import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cookie } from "lucide-react";
import { applyCookieConsent } from "../analytics";
import { getCookieConsent, hasCookieDecision, CONSENT_REVIEW_REQUESTED_EVENT } from "../cookieConsent";

/**
 * Recusar e aceitar com o mesmo peso visual (Guia de Cookies da ANPD, 2022): destacar só
 * o "aceitar" empurra a escolha. Os dois botões usam esta mesma classe.
 */
const BOTAO_ESCOLHA =
  "flex-1 rounded-control border border-ink/25 bg-frame px-2 whitespace-nowrap py-2 text-xs font-medium sm:flex-none sm:px-4 sm:text-sm text-ink transition-colors hover:bg-paper-alt";

/**
 * Alternador on/off pra uma categoria de cookie. Essencial não usa isso (é
 * sempre ligado, sem escolha); só "Análise" tem estado pra alternar.
 */
function Alternador({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-brand" : "bg-ink/15"
      }`}
    >
      <span
        className="inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform"
        style={{ transform: checked ? "translateX(18px)" : "translateX(3px)" }}
      />
    </button>
  );
}

/**
 * Banner de cookies com três saídas: aceitar tudo, recusar o não essencial, e
 * personalizar (expande o próprio banner em vez de abrir outro componente).
 *
 * O link "Preferências de cookies" do rodapé reabre isso já expandido, com o
 * alternador refletindo a escolha salva: editar a decisão tem que ser tão
 * fácil quanto dar a decisão pela primeira vez.
 */
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(() => !hasCookieDecision());
  const [expandido, setExpandido] = useState(false);
  const [analytics, setAnalytics] = useState(() => getCookieConsent()?.analytics ?? false);

  useEffect(() => {
    const onReviewRequested = () => {
      setAnalytics(getCookieConsent()?.analytics ?? false);
      setExpandido(true);
      setVisible(true);
    };
    window.addEventListener(CONSENT_REVIEW_REQUESTED_EVENT, onReviewRequested);
    return () => window.removeEventListener(CONSENT_REVIEW_REQUESTED_EVENT, onReviewRequested);
  }, []);

  if (!visible) return null;

  const decidir = (aceitouAnalytics: boolean) => {
    applyCookieConsent(aceitouAnalytics);
    setVisible(false);
    setExpandido(false);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 glass p-3 sm:p-5">
      <div className="mx-auto flex max-w-4xl flex-col gap-2 sm:gap-4">
        <div className="flex items-start gap-3">
          <Cookie className="mt-0.5 hidden h-5 w-5 shrink-0 text-ink-soft sm:block" strokeWidth={1.5} />
          <p className="text-xs leading-snug font-light text-ink-soft sm:text-sm sm:leading-relaxed">
            Usamos cookies essenciais e, com sua permissão, cookies de análise do site e do aplicativo (PostHog e
            Google, processados nos EUA). Veja a{" "}
            <Link to="/privacidade" className="text-ink underline underline-offset-2">
              política de privacidade
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 sm:gap-x-8 sm:gap-y-4 sm:border-t sm:border-paper-border sm:pt-4">
          {expandido ? (
            <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
              <span className="flex items-center gap-2.5">
                <span className="text-sm font-medium text-ink">Essenciais</span>
                <span className="text-xs font-medium uppercase tracking-wide text-ink-muted">Sempre ativo</span>
              </span>
              <span className="flex items-center gap-2.5">
                <span className="text-sm font-medium text-ink">Análise</span>
                <Alternador checked={analytics} onChange={setAnalytics} label="Cookies de análise" />
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setExpandido(true)}
              className="py-2 text-xs font-medium text-ink-soft underline decoration-ink/20 underline-offset-2 transition-colors hover:text-ink sm:text-sm"
            >
              Personalizar
            </button>
          )}

          <div className="flex grow flex-wrap gap-1.5 sm:grow-0 sm:gap-2">
            <button type="button" onClick={() => decidir(false)} className={BOTAO_ESCOLHA}>
              Recusar não essenciais
            </button>
            {expandido ? (
              <button type="button" onClick={() => decidir(analytics)} className={BOTAO_ESCOLHA}>
                Salvar preferências
              </button>
            ) : (
              <button type="button" onClick={() => decidir(true)} className={BOTAO_ESCOLHA}>
                Aceitar todos
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
