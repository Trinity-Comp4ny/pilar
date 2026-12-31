import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePageTitle } from "@/hooks/usePageTitle";
import { mfaDevBypass } from "@/lib/mfaDevBypass";
import { monitoring } from "@/lib/monitoring";
import {
  guardarAutorizacaoPendente,
  hostDoRetorno,
  idDeAutorizacaoValido,
  irPara,
  limparAutorizacaoPendente,
  redirecionamentoSeguro,
} from "@/lib/oauthPendente";
import { Button } from "@/components/ui/button";
import { AuthShell } from "@/components/auth/AuthShell";
import { TituloAuth, botaoAuth, linkAuth } from "@/components/auth/campos";
import { EntryVeil } from "@/components/motion/EntryVeil";

/**
 * Tela de autorização do conector (SPEC 151). O ChatGPT, o Claude ou outro cliente MCP manda o
 * usuário para cá pelo servidor OAuth 2.1 do Supabase Auth; ele vê quem está pedindo, o que o
 * app vai poder fazer (só consultar) e decide. A decisão volta para o app pelo redirect que o
 * próprio Supabase Auth monta.
 *
 * Fora do PrivateRoute de propósito: sem login, o PrivateRoute mandaria para a landing e o
 * pedido se perderia. Aqui a tela guarda o pedido e manda para o login; o PrivateRoute retoma.
 */

type Detalhes = {
  clienteId: string | null;
  cliente: string;
  retorno: string | null;
};

type Estado =
  | { tipo: "carregando" }
  | { tipo: "pronto"; detalhes: Detalhes }
  | { tipo: "redirecionando" }
  | { tipo: "erro"; mensagem: string };

const LINK_INVALIDO = "Este pedido de conexão não é válido ou já expirou. Volte ao app que pediu e conecte de novo.";

/**
 * O app registra um cliente novo a cada reconexão. Sem isto, sobrariam várias autorizações do
 * mesmo app. Só tira acesso, nunca passa permissão adiante. Falhar aqui não impede a conexão.
 */
async function substituirConexoesAntigas({ clienteId, cliente }: Detalhes) {
  if (!clienteId) return;
  try {
    const { data } = await supabase.auth.oauth.listGrants();
    for (const { client } of data ?? []) {
      if (client.id !== clienteId && client.name?.trim() === cliente) {
        await supabase.auth.oauth.revokeGrant({ clientId: client.id });
      }
    }
  } catch (e) {
    monitoring.captureException(e, { context: "oauth-autorizar", decisao: "substituir" });
  }
}

export default function Autorizar() {
  usePageTitle("Conectar app");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const authorizationId = params.get("authorization_id");
  const idValido = idDeAutorizacaoValido(authorizationId);
  const { loading, isAuthenticated, mfaChallengeRequired, profile, user, signOut } = useAuth();
  const precisaMfa = mfaChallengeRequired && !mfaDevBypass();
  const podeCarregar = idValido && !loading && isAuthenticated && !precisaMfa;

  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [decidindo, setDecidindo] = useState<"permitir" | "recusar" | null>(null);

  useEffect(() => {
    if (!podeCarregar) return;
    // A tela assumiu o pedido: o PrivateRoute não deve trazer o usuário de volta para cá.
    limparAutorizacaoPendente();
    let ativo = true;
    void (async () => {
      const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
      if (!ativo) return;
      if (error || !data) {
        setEstado({ tipo: "erro", mensagem: LINK_INVALIDO });
        return;
      }
      // Já autorizado antes: o Supabase devolve direto o retorno, sem pedir de novo.
      if (!("authorization_id" in data)) {
        const destino = redirecionamentoSeguro(data.redirect_url);
        if (!destino) {
          setEstado({ tipo: "erro", mensagem: LINK_INVALIDO });
          return;
        }
        setEstado({ tipo: "redirecionando" });
        irPara(destino);
        return;
      }
      setEstado({
        tipo: "pronto",
        detalhes: {
          clienteId: data.client?.id ?? null,
          cliente: data.client?.name?.trim() || "Um app externo",
          retorno: hostDoRetorno(data.redirect_uri),
        },
      });
    })();
    return () => {
      ativo = false;
    };
  }, [podeCarregar, authorizationId]);

  if (!idValido) return <Erro mensagem={LINK_INVALIDO} onVoltar={() => navigate("/inicio")} />;
  if (loading) return <EntryVeil />;
  if (!isAuthenticated) {
    guardarAutorizacaoPendente(authorizationId);
    return <Navigate to="/login" replace />;
  }
  if (precisaMfa) {
    guardarAutorizacaoPendente(authorizationId);
    return <Navigate to="/mfa" replace />;
  }

  const decidir = async (decisao: "permitir" | "recusar") => {
    setDecidindo(decisao);
    const { data, error } =
      decisao === "permitir"
        ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
        : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
    const destino = redirecionamentoSeguro(data?.redirect_url);
    if (error || !destino) {
      if (error) monitoring.captureException(error, { context: "oauth-autorizar", decisao });
      setDecidindo(null);
      setEstado({ tipo: "erro", mensagem: LINK_INVALIDO });
      return;
    }
    setEstado({ tipo: "redirecionando" });
    if (decisao === "permitir" && estado.tipo === "pronto") await substituirConexoesAntigas(estado.detalhes);
    irPara(destino);
  };

  const trocarDeConta = async () => {
    await signOut();
    guardarAutorizacaoPendente(authorizationId);
    navigate("/login", { replace: true });
  };

  if (estado.tipo === "carregando" || estado.tipo === "redirecionando") {
    return <EntryVeil label={estado.tipo === "redirecionando" ? "Voltando ao app" : "Carregando o pedido"} />;
  }
  if (estado.tipo === "erro") {
    return <Erro mensagem={estado.mensagem} onVoltar={() => navigate("/inicio")} />;
  }

  const { cliente, retorno } = estado.detalhes;
  const empresa = profile?.empresas?.nome ?? "seu escritório";

  return (
    <Moldura>
      <TituloAuth titulo={`Conectar ${cliente} à Pilar`}>
        {cliente} vai consultar os dados de <span className="font-medium text-ink">{empresa}</span> com o seu acesso.
      </TituloAuth>

      <div className="space-y-4 rounded-lg border border-border bg-paper p-4 text-sm">
        <Lista
          titulo="Vai poder"
          icone="sim"
          itens={[
            "Consultar projetos, aditivos, propostas, leads e clientes",
            "Ver o resumo financeiro, se o seu perfil vê o financeiro",
          ]}
        />
        <Lista
          titulo="Não vai poder"
          icone="nao"
          itens={[
            "Mudar nada antes de você ligar em Configurações, Integrações",
            "Apagar nada na Pilar",
            "Ver o que o seu perfil não vê no app",
          ]}
        />
      </div>

      <p className="mb-5 mt-4 text-[13px] leading-normal text-muted-foreground">
        {retorno ? (
          <>
            Depois da decisão você volta para <span className="font-medium text-ink-soft">{retorno}</span>.{" "}
          </>
        ) : null}
        Só permita se foi você quem pediu esta conexão.
      </p>

      <div className="flex flex-col gap-3">
        <Button
          variant="brand"
          className={botaoAuth}
          loading={decidindo === "permitir"}
          disabled={decidindo !== null}
          onClick={() => void decidir("permitir")}
        >
          Permitir acesso
        </Button>
        <Button
          variant="outline"
          className={botaoAuth}
          loading={decidindo === "recusar"}
          disabled={decidindo !== null}
          onClick={() => void decidir("recusar")}
        >
          Recusar
        </Button>
      </div>

      <p className="mt-5 text-[13px] text-muted-foreground">
        Entrou como <span className="text-ink-soft">{user?.email}</span>.{" "}
        <button type="button" onClick={() => void trocarDeConta()} disabled={decidindo !== null} className={linkAuth}>
          Trocar de conta
        </button>
      </p>
    </Moldura>
  );
}

function Moldura({ children }: { children: ReactNode }) {
  return (
    <AuthShell titulo="Seus dados no assistente que você já usa." texto="O app só vê o que o seu perfil vê na Pilar.">
      {children}
    </AuthShell>
  );
}

function Lista({ titulo, icone, itens }: { titulo: string; icone: "sim" | "nao"; itens: string[] }) {
  const Icone = icone === "sim" ? Check : X;
  return (
    <div className="space-y-2">
      <p className="font-medium text-ink">{titulo}</p>
      <ul className="space-y-1.5">
        {itens.map((item) => (
          <li key={item} className="flex items-start gap-2 text-ink-soft">
            <Icone
              className={`mt-0.5 h-4 w-4 shrink-0 ${icone === "sim" ? "text-positive-strong" : "text-ink-muted"}`}
              aria-hidden
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Erro({ mensagem, onVoltar }: { mensagem: string; onVoltar: () => void }) {
  return (
    <Moldura>
      <TituloAuth titulo="Não deu para conectar">{mensagem}</TituloAuth>
      <Button variant="brand" className={botaoAuth} onClick={onVoltar}>
        Ir para a Pilar
      </Button>
    </Moldura>
  );
}
