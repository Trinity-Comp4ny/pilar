import { Card, CardContent } from "@/components/ui/card";
import { PontoStatus } from "@/components/StatusBadge";
import { useStatusAgenda } from "@/hooks/useGoogleAgenda";
import { useStatusDrive } from "@/hooks/useGoogleDrive";
import type { StatusTone } from "@/lib/status";
import { useEstadoAutodesk } from "./Autodesk";

type Leitura = { isLoading?: boolean; isError: boolean };
type Estado = [StatusTone, string];

const estadoDe = (q: Leitura, situacao: () => Estado): Estado =>
  q.isLoading ? ["neutral", "Verificando"] : q.isError ? ["danger", "Sem resposta agora"] : situacao();

/** Uma linha por fonte: o que a Pilar faz com ela e como está neste momento (SPEC 193). */
export function ResumoFontes() {
  const drive = useStatusDrive();
  const agenda = useStatusAgenda();
  const autodesk = useEstadoAutodesk();

  const fontes: { nome: string; uso: string; estado: Estado }[] = [
    {
      nome: "Google Drive",
      uso: "Lê e envia arquivos nas pastas dos projetos. O arquivo fica no Drive.",
      estado: estadoDe(drive, () => (drive.data?.conectado ? ["done", "Conectado"] : ["neutral", "Não conectado"])),
    },
    {
      nome: "Google Agenda",
      uso: "Mostra as reuniões da sua conta e grava só o que você cria ou edita na Pilar.",
      estado: estadoDe(agenda, () =>
        !agenda.data?.conectado
          ? ["neutral", "Não conectado"]
          : agenda.data.reconectar
            ? ["danger", "Conecte de novo"]
            : ["done", "Conectado"]
      ),
    },
    {
      nome: "Autodesk",
      uso: "Lê nome e versão dos arquivos vinculados. Não altera nada.",
      estado: estadoDe(autodesk, () =>
        autodesk.data?.conectado
          ? ["done", "Conectado"]
          : autodesk.data?.configurado
            ? ["neutral", "Não conectado"]
            : ["neutral", "Ainda não disponível"]
      ),
    },
    {
      nome: "Extrato bancário",
      uso: "Você envia o arquivo em Financeiro, Conciliação. Não há ligação com o banco.",
      estado: ["info", "Envio manual"],
    },
  ];

  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        <div>
          <h3 className="font-semibold text-ink">Fontes</h3>
          <p className="text-sm text-muted-foreground">
            Conectar uma fonte não autoriza a Pilar a escrever nela sozinha. O que roda sem ninguém pedir fica em
            Agentes, Serviços, onde o administrador liga e pausa.
          </p>
        </div>
        <ul className="divide-y divide-border-subtle" aria-label="Fontes de dados">
          {fontes.map(({ nome, uso, estado: [tom, texto] }) => (
            <li
              key={nome}
              className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{nome}</p>
                <p className="text-xs text-muted-foreground">{uso}</p>
              </div>
              <PontoStatus tom={tom} className="shrink-0">
                {texto}
              </PontoStatus>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
