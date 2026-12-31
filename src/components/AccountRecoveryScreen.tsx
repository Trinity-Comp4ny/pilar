import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { monitoring } from "@/lib/monitoring";
import { usePageTitle } from "@/hooks/usePageTitle";
import { Button } from "@/components/ui/button";
import { AuthShell } from "@/components/auth/AuthShell";
import { TituloAuth, VoltarAuth, botaoAuth } from "@/components/auth/campos";
import { EntryVeil } from "@/components/motion/EntryVeil";

type RecoveryState = "checking" | "missing" | "error";

export function AccountRecoveryScreen() {
  usePageTitle("Acesso ao escritório");
  const { user, profileError, refreshProfile, signOut } = useAuth();
  const [state, setState] = useState<RecoveryState>(profileError ? "error" : "checking");
  const [attempt, setAttempt] = useState(0);
  const refreshProfileRef = useRef(refreshProfile);
  useEffect(() => {
    refreshProfileRef.current = refreshProfile;
  }, [refreshProfile]);

  useEffect(() => {
    let active = true;
    const recover = async () => {
      try {
        // Erro de infraestrutura não prova ausência de profile.
        if (profileError) {
          if (attempt === 0) return;
          await refreshProfileRef.current();
          if (active) setState("error");
          return;
        }
        const { data, error } = await supabase.rpc("aceitar_convite_pendente");
        if (error) throw error;
        if (!active) return;
        if (!data) {
          setState("missing");
          return;
        }
        const { error: sessionError } = await supabase.auth.refreshSession();
        if (sessionError) throw sessionError;
        await refreshProfileRef.current();
        // Se a consulta não conseguiu atualizar o contexto, permite retry.
        if (active) setState("error");
      } catch (error) {
        monitoring.captureException(error, { context: "account-recovery", userId: user?.id });
        if (active) setState("error");
      }
    };
    void recover();
    return () => {
      active = false;
    };
  }, [user?.id, attempt, profileError]);

  const retry = () => {
    setState("checking");
    setAttempt((value) => value + 1);
  };

  if (state === "checking") return <EntryVeil label="Verificando o acesso da sua conta" />;

  const email = <span className="[overflow-wrap:anywhere] font-medium text-ink">{user?.email ?? "este e-mail"}</span>;

  return (
    <AuthShell
      titulo="O acesso vem do escritório."
      texto="Quem administra a conta convida e define o que cada pessoa vê."
    >
      {state === "missing" ? (
        <TituloAuth titulo="Sua conta está sem escritório">
          Peça ao administrador um novo convite para {email}. Depois de aceitar, verifique de novo aqui.
        </TituloAuth>
      ) : (
        <TituloAuth titulo="Não deu para verificar seu acesso">
          A conta {email} continua a mesma. Confira a internet e tente de novo.
        </TituloAuth>
      )}
      <Button variant="brand" className={botaoAuth} onClick={retry}>
        Verificar novamente
      </Button>
      <VoltarAuth onClick={() => void signOut()}>Sair</VoltarAuth>
    </AuthShell>
  );
}
