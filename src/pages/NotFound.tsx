import { useEffect, useState } from "react";
import { useLocation, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AuthShell } from "@/components/auth/AuthShell";
import { TituloAuth, botaoAuth, linkAuth } from "@/components/auth/campos";
import { PageLoader } from "@/components/motion/PageLoader";
import { usePageTitle } from "@/hooks/usePageTitle";
import { CONTATOS_PILAR } from "@/lib/contatosPilar";

const NotFound = () => {
  usePageTitle("Página não encontrada");
  const location = useLocation();
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (mounted) setIsAuthenticated(!!session);
    };
    check();
    return () => {
      mounted = false;
    };
  }, []);

  if (isAuthenticated === null) {
    return <PageLoader size="page" className="min-h-dvh" />;
  }

  return (
    <AuthShell titulo="Faltou uma peça aqui." texto="O resto da Pilar continua no lugar." passo={2}>
      <p className="mb-3 text-sm font-medium text-muted-foreground">Erro 404</p>
      <TituloAuth titulo="Página não encontrada">
        O endereço <span className="[overflow-wrap:anywhere] font-medium text-ink">{location.pathname}</span> não existe
        ou mudou de lugar.
      </TituloAuth>

      <div className="flex flex-col gap-3">
        <Button variant="brand" className={botaoAuth} asChild>
          <Link to={isAuthenticated ? "/inicio" : "/"}>Ir para o Início</Link>
        </Button>
        <Button type="button" variant="outline" className={botaoAuth} onClick={() => navigate(-1)}>
          Página anterior
        </Button>
      </div>

      <div className="mt-6 space-y-2 text-sm text-ink-soft">
        {!isAuthenticated && (
          <p>
            Quer acessar sua conta?{" "}
            <Link to="/login" className={linkAuth}>
              Ir para login
            </Link>
          </p>
        )}
        <p>
          Acha que é um erro?{" "}
          <a href={`mailto:${CONTATOS_PILAR.suporte}`} className={linkAuth}>
            Fale com o suporte
          </a>
        </p>
      </div>
    </AuthShell>
  );
};

export default NotFound;
