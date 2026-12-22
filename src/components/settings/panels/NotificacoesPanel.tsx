import { Laptop, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { formatDate } from "@/lib/format";
import { PermissaoNegadaError } from "@/lib/push";
import { getSafeErrorMessage } from "@/lib/safeError";
import {
  usePushAparelhos,
  usePushEstado,
  useAtivarPush,
  useRemoverAparelhoPush,
  type EstadoPush,
} from "@/hooks/usePushNotificacoes";
import { PreferenciasCategorias } from "@/pages/notificacoes/PreferenciasCategorias";

const BLOQUEADO =
  "As notificações estão bloqueadas neste navegador. Libere no cadeado ao lado do endereço do site e volte aqui.";

/** Por que não dá para ativar aqui, quando não dá. */
function motivoIndisponivel(estado: EstadoPush): string | null {
  switch (estado.suporte) {
    case "precisa-instalar":
      return "No iPhone e no iPad, adicione o Pilar à Tela de Início (Compartilhar, depois Adicionar à Tela de Início) e abra por lá para ativar.";
    case "nao-suportado":
      return "Este navegador não mostra notificações do sistema. Use Chrome, Edge, Firefox ou Safari atualizados.";
    case "nao-configurado":
      return "A notificação do sistema ainda não está disponível neste ambiente.";
    default:
      return estado.permissao === "denied" && !estado.ativo ? BLOQUEADO : null;
  }
}

function ehCelular(rotulo: string | null): boolean {
  return !!rotulo && /iPhone|iPad|Android/.test(rotulo);
}

export function NotificacoesPanel() {
  const estado = usePushEstado();
  const aparelhos = usePushAparelhos();
  const ativar = useAtivarPush();
  const remover = useRemoverAparelhoPush();

  const alternar = (ligar: boolean) => {
    if (!estado.data) return;
    if (ligar) {
      ativar.mutate(undefined, {
        onError: (err) =>
          err instanceof PermissaoNegadaError
            ? toast.error("Notificações bloqueadas", { description: BLOQUEADO })
            : toast.error("Não foi possível ativar", {
                description: getSafeErrorMessage(err, "Tente de novo em instantes."),
              }),
      });
      return;
    }
    if (!estado.data.endpoint) return;
    remover.mutate(
      { endpoint: estado.data.endpoint },
      {
        onError: (err) =>
          toast.error("Não foi possível desativar", {
            description: getSafeErrorMessage(err, "Tente de novo em instantes."),
          }),
      }
    );
  };

  const motivo = estado.data ? motivoIndisponivel(estado.data) : null;
  const podeAlternar =
    estado.data?.suporte === "suportado" && (estado.data.ativo || estado.data.permissao !== "denied");
  const outros = (aparelhos.data ?? []).filter((a) => a.endpoint !== estado.data?.endpoint);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notificação do sistema</CardTitle>
          <CardDescription>
            O aviso aparece na tela do computador ou do celular, mesmo com o Pilar fechado. Ao clicar, abre direto no
            que precisa da sua atenção.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {estado.isLoading ? (
            <Esqueleto linhas={2} label="Carregando notificações" />
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 rounded-lg border border-black/5 px-4 py-3">
                <Label htmlFor="push-este-aparelho" className="space-y-0.5">
                  <span className="block text-sm font-medium text-ink">Neste aparelho</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {estado.data?.ativo ? "Ativas. Os avisos chegam aqui." : "Desativadas."}
                  </span>
                </Label>
                <Switch
                  id="push-este-aparelho"
                  checked={!!estado.data?.ativo}
                  disabled={!podeAlternar || ativar.isPending || remover.isPending}
                  onCheckedChange={alternar}
                />
              </div>
              {motivo && <p className="text-xs text-muted-foreground">{motivo}</p>}
            </>
          )}

          {outros.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Outros aparelhos</p>
              <ul className="divide-y divide-black/5 rounded-lg border border-black/5">
                {outros.map((a) => {
                  const Icone = ehCelular(a.aparelho) ? Smartphone : Laptop;
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="flex min-w-0 items-center gap-2.5 text-sm text-ink">
                        <Icone className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{a.aparelho ?? "Navegador"}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">desde {formatDate(a.created_at)}</span>
                      </span>
                      <Button
                        size="xs"
                        variant="ghost"
                        loading={remover.isPending && remover.variables?.id === a.id}
                        onClick={() => remover.mutate({ id: a.id, endpoint: a.endpoint })}
                      >
                        Remover
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">O que chega</CardTitle>
          <CardDescription>
            Por categoria e por canal. Vale só para você. Tarefas ficam fora do aparelho por padrão, porque mudam o
            tempo todo; menção a você sempre chega.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PreferenciasCategorias />
          <p className="mt-3 text-xs text-muted-foreground">
            Por e-mail, alerta urgente sai em minutos se você não viu no app. O resto vai num resumo toda segunda-feira.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
