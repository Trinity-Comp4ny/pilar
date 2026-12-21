import { Check, Mail } from "lucide-react";

interface PaymentSuccessProps {
  email: string;
  planNome: string;
  /** Valor com o ciclo, ex.: "R$ 499,00 por mês". */
  valor: string;
  inviteDispatched: boolean;
}

const PRIMEIROS_PASSOS = [
  {
    titulo: "Traga o que você já tem",
    texto: "Planilha de projetos, contratos em PDF ou o extrato do banco.",
  },
  { titulo: "Chame a equipe", texto: "Usuários ilimitados. Cada pessoa entra pelo convite no e-mail." },
  { titulo: "Abra a primeira obra no Campo", texto: "O mestre registra o dia e você confere." },
];

export function PaymentSuccess({ email, planNome, valor, inviteDispatched }: PaymentSuccessProps) {
  return (
    <div className="animate-in fade-in space-y-8 py-6 text-center duration-500">
      <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand text-ink">
        <Check className="h-8 w-8" />
      </div>

      <div>
        <p className="text-sm font-medium text-positive-strong">Pagamento confirmado</p>
        <h2 className="mt-1 text-4xl font-medium tracking-tight text-ink">Assinatura ativa.</h2>
        <p className="mt-2.5 text-base text-ink-soft">
          Plano {planNome} · {valor}
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-2xl border border-border bg-paper p-5 text-left">
        <Mail className="h-5 w-5 shrink-0 text-ink" />
        <div>
          <p className="text-sm font-medium text-ink">{inviteDispatched ? "Email enviado" : "Enviando email..."}</p>
          <p className="text-sm text-muted-foreground">
            Verifique <span className="font-medium text-ink-soft">{email}</span> para definir sua senha e entrar na
            Pilar.
          </p>
        </div>
      </div>

      <ol className="grid gap-3 text-left sm:grid-cols-3">
        {PRIMEIROS_PASSOS.map((passo, i) => (
          <li key={passo.titulo} className="rounded-2xl border border-border p-4">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-ink">
              {i + 1}
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">{passo.titulo}</p>
            <p className="mt-1 text-xs text-muted-foreground">{passo.texto}</p>
          </li>
        ))}
      </ol>

      <p className="text-xs text-muted-foreground">
        O e-mail não chegou em 5 minutos? Confira o spam ou fale com o suporte.
      </p>
    </div>
  );
}
