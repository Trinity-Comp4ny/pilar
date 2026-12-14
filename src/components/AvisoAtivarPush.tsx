import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { AvisoCanto } from "@/components/AvisoCanto";
import { Button } from "@/components/ui/button";
import { useTemAvisoNoCanto } from "@/lib/avisosCanto";
import { useAtivarPush, usePushEstado } from "@/hooks/usePushNotificacoes";
import { PermissaoNegadaError } from "@/lib/push";
import { getSafeErrorMessage } from "@/lib/safeError";

export const CHAVE_ADIADO_PUSH = "pilar.push.adiado-em";
/** "Agora não" vale por duas semanas; depois o cartão volta uma vez. */
export const ADIAMENTO_MS = 14 * 24 * 60 * 60 * 1000;
/** Não pedir na entrada: quem recusa no primeiro segundo não deixa perguntar de novo. */
export const ESPERA_MS = 20_000;

function adiadoAte(agora: number): boolean {
  try {
    const em = Number(localStorage.getItem(CHAVE_ADIADO_PUSH) ?? 0);
    return em > 0 && agora - em < ADIAMENTO_MS;
  } catch {
    return false;
  }
}

/**
 * Convite para a notificação do sistema, no canto inferior direito. Só aparece
 * onde dá para ativar, para quem ainda não decidiu, depois de um tempo de uso e
 * sem outro aviso no canto.
 * Antes do pedido do navegador, explica o porquê: o "Permitir" do navegador
 * sozinho, sem contexto, é recusado.
 */
export function AvisoAtivarPush() {
  const estado = usePushEstado();
  const ativar = useAtivarPush();
  const [pronto, setPronto] = useState(false);
  // Um aviso por vez: espera o outro (Termos) sair do canto. Decide uma vez; depois de
  // aparecer, o próprio cartão entra na contagem e não pode se esconder por ela.
  const outroAviso = useTemAvisoNoCanto();
  const [liberado, setLiberado] = useState(false);
  const [feito, setFeito] = useState(false);
  const [adiado, setAdiado] = useState(() => adiadoAte(Date.now()));

  useEffect(() => {
    const t = setTimeout(() => setPronto(true), ESPERA_MS);
    return () => clearTimeout(t);
  }, []);

  const e = estado.data;
  const elegivel = !!e && e.suporte === "suportado" && !e.ativo && e.permissao !== "denied";

  // Ajuste durante a renderização (padrão do React para estado derivado que trava).
  if (!liberado && pronto && elegivel && !outroAviso) setLiberado(true);

  if (!liberado || adiado || feito || !elegivel) return null;

  const adiar = () => {
    try {
      localStorage.setItem(CHAVE_ADIADO_PUSH, String(Date.now()));
    } catch {
      // sem armazenamento: some só nesta tela
    }
    setAdiado(true);
  };

  // Sucesso: o cartão sai sozinho (o estado vira ativo). Recusa no navegador: sai e não volta
  // por duas semanas. Só erro de verdade vira toast.
  const ativarAgora = () =>
    ativar.mutate(undefined, {
      onSuccess: () => setFeito(true),
      onError: (err) => {
        if (err instanceof PermissaoNegadaError) {
          adiar();
          return;
        }
        toast.error("Não foi possível ativar", {
          description: getSafeErrorMessage(err, "Tente de novo em instantes."),
        });
      },
    });

  return (
    <AvisoCanto
      icone={<BellRing className="h-4 w-4" strokeWidth={2} />}
      titulo="Receber avisos fora do Pilar"
      acoes={
        <>
          <Button size="xs" variant="ghost" className="px-2" onClick={adiar}>
            Agora não
          </Button>
          <Button size="xs" variant="brand" className="px-3" loading={ativar.isPending} onClick={ativarAgora}>
            Ativar
          </Button>
        </>
      }
    >
      Menção a você, orçamento estourado e prazo chegando aparecem na tela do computador ou do celular, mesmo com o
      Pilar fechado.
    </AvisoCanto>
  );
}
