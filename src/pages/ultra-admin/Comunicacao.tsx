import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { PilarPage } from "@/components/PilarPage";
import { usePageTitle } from "@/hooks/usePageTitle";
import { CONTATOS_PILAR } from "@/lib/contatosPilar";
import { formatDateTime } from "@/lib/format";
import { saudeDoEmail } from "./emailsLib";
import { useEnviosDeEmail, useSupressoesDeEmail } from "./useEmails";

/** Regras que valem hoje no servidor (SPEC 096 e migrations de notificação). Mudou lá, muda aqui. */
const REGRAS = [
  ["Menção com @", "Na hora"],
  ["Resposta de chamado ao cliente", "Se não for lida em 5 minutos"],
  ["Alerta de alta prioridade", "Se não for lido em 5 minutos"],
  ["Resumo das pendências", "Segunda, 8h (Brasília)"],
  ["Chamado aberto ou respondido pelo cliente", "Na hora, para a equipe"],
] as const;

function Secao({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-black/10 bg-background p-4 md:p-5">
      <h2 className="text-sm font-semibold text-ink">{titulo}</h2>
      <dl className="mt-2 divide-y divide-black/5">{children}</dl>
      {nota && <p className="mt-3 text-xs text-ink-muted">{nota}</p>}
    </section>
  );
}

function Item({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 text-sm">
      <dt className="text-ink-soft">{rotulo}</dt>
      <dd className="wrap-break-word text-ink">{children}</dd>
    </div>
  );
}

export default function Comunicacao() {
  usePageTitle("Comunicação · Ultra admin");
  const envios = useEnviosDeEmail(7);
  const bloqueios = useSupressoesDeEmail();
  const saude = saudeDoEmail(envios.data?.envios ?? []);
  // Sem dado (carregando ou erro) não vira zero.
  const valor = (v: ReactNode) => (envios.isLoading ? "..." : envios.error ? "Indisponível" : v);
  const quando = (iso: string | null) => (iso ? formatDateTime(iso) : "Nenhum em 7 dias");

  return (
    <PilarPage title="Configurações de comunicação">
      <div className="grid gap-3 lg:grid-cols-2">
        <Secao titulo="Contatos oficiais" nota="Somente leitura: os valores ficam no código do aplicativo.">
          <Item rotulo="Suporte">{CONTATOS_PILAR.suporte}</Item>
          <Item rotulo="WhatsApp">{CONTATOS_PILAR.whatsapp}</Item>
          <Item rotulo="Remetente padrão">{CONTATOS_PILAR.remetente}</Item>
        </Secao>

        <Secao
          titulo="E-mail transacional (Resend)"
          nota={
            <>
              Tirado do histórico dos últimos 7 dias.{" "}
              <Link to="/ultra-admin/emails" className="underline underline-offset-2">
                Ver e-mails
              </Link>
              . O limite do plano é acompanhado no painel do Resend.
            </>
          }
        >
          <Item rotulo="Último envio">{valor(quando(saude.ultimoEnvio))}</Item>
          <Item rotulo="Última entrega confirmada">{valor(quando(saude.ultimaEntrega))}</Item>
          <Item rotulo="Com problema">{valor(saude.comProblema)}</Item>
          <Item rotulo="Endereços bloqueados">
            {bloqueios.data?.length ?? (bloqueios.error ? "Indisponível" : "...")}
          </Item>
        </Secao>

        <Secao titulo="Quando o e-mail sai" nota="Quem desligou o e-mail de uma categoria não recebe os avisos dela.">
          {REGRAS.map(([rotulo, quandoSai]) => (
            <Item key={rotulo} rotulo={rotulo}>
              {quandoSai}
            </Item>
          ))}
        </Secao>
      </div>
    </PilarPage>
  );
}
