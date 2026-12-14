import { useNavigate } from "react-router-dom";
import { MfaChallenge } from "@/components/MfaChallenge";
import { useAuth } from "@/contexts/AuthContext";
import { usePageTitle } from "@/hooks/usePageTitle";
import { AuthShell } from "@/components/auth/AuthShell";
import { VoltarAuth } from "@/components/auth/campos";

export default function MfaChallengePage() {
  usePageTitle("Verificação de dois fatores");
  const navigate = useNavigate();
  const { signOut, refreshMfaLevel } = useAuth();

  const handleVerified = async () => {
    await refreshMfaLevel();
    sessionStorage.setItem("pilar_post_login", "1");
    navigate("/inicio", { replace: true });
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  return (
    <AuthShell titulo="Mais uma camada de segurança." texto="O código muda a cada 30 segundos no app autenticador.">
      <MfaChallenge onVerified={handleVerified} />
      <VoltarAuth onClick={handleLogout}>Sair</VoltarAuth>
    </AuthShell>
  );
}
