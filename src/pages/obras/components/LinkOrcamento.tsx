import { ExternalLink } from "lucide-react";
import { urlHttp } from "@/lib/urlSegura";

/** Ícone que abre o orçamento da proposta. Link que não é http(s) não aparece. */
export function LinkOrcamento({ href }: { href: string | null | undefined }) {
  const seguro = urlHttp(href);
  if (!seguro) return null;
  return (
    <a
      href={seguro}
      target="_blank"
      rel="noopener noreferrer"
      className="ml-1.5 inline-flex text-muted-foreground hover:text-ink"
      title="Abrir orçamento"
    >
      <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}
