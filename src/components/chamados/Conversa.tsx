import { useEffect, useState } from "react";
import { Lock, RotateCcw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { urlAnexoChamado } from "@/hooks/useChamados";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Balao({
  autor,
  quando,
  tom = "cliente",
  children,
}: {
  autor: string;
  quando: string;
  tom?: "cliente" | "pilar" | "interna";
  children: React.ReactNode;
}) {
  return (
    <article
      className={cn(
        "space-y-1.5 rounded-lg p-3 text-sm leading-relaxed text-ink",
        tom === "cliente" && "mr-6 bg-muted/60",
        tom === "pilar" && "ml-6 border border-black/10",
        tom === "interna" && "ml-6 border border-dashed border-black/20 bg-warning-soft"
      )}
    >
      <p className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        {tom === "interna" && <Lock size={12} aria-hidden />}
        {tom === "interna" && "Nota interna · "}
        {autor} · {formatDateTime(quando)}
      </p>
      {children}
    </article>
  );
}

/** Bucket privado: a imagem só existe por URL assinada, gerada na hora. */
export function Anexo({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    urlAnexoChamado(path).then(
      (u) => vivo && setUrl(u),
      () => vivo && setErro(true)
    );
    return () => {
      vivo = false;
    };
  }, [path]);

  if (erro) return <p className="text-ink-muted">Não deu pra abrir o print. Feche e abra de novo.</p>;
  if (!url) return <Skeleton className="h-40 w-full" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <img src={url} alt={alt} className="w-full rounded-lg border border-black/10 object-contain" />
    </a>
  );
}

/** Linha discreta de mudança de status: "Chamado reaberto" quando saiu de resolvido/encerrado. */
export function EventoLinha({
  evento,
  rotulo,
}: {
  evento: { tipo: string; para: string | null; reabertura: boolean; created_at: string };
  rotulo: (status: string) => string;
}) {
  if (evento.tipo !== "status" || !evento.para) return null;
  return (
    <p className="flex items-center justify-center gap-1.5 text-xs text-ink-muted">
      <RotateCcw size={12} aria-hidden className={evento.reabertura ? "" : "hidden"} />
      <span>
        {evento.reabertura ? `Chamado reaberto (${rotulo(evento.para)})` : rotulo(evento.para)} ·{" "}
        {formatDateTime(evento.created_at)}
      </span>
    </p>
  );
}
