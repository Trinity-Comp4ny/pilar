import type { ReactNode } from "react";
import { Download } from "lucide-react";
import { trackCta } from "../analytics";

interface Props {
  /** Caminho em public/, sem a extensão. */
  arquivo: string;
  formatos: { extensao: string; rotulo: string }[];
  /** Nome do evento: `baixar_<evento>_<extensao>`. */
  evento: string;
  local: string;
  previa: { alt: string; largura: number; altura: number };
  /** Coluna ao lado (como preencher). */
  children: ReactNode;
}

/** Botões de download, prévia do arquivo e a explicação ao lado: o corpo das páginas de modelo. */
export function ModeloParaBaixar({ arquivo, formatos, evento, local, previa, children }: Props) {
  return (
    <section className="bg-paper px-5 pb-16 md:px-10 md:pb-20">
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap gap-3">
            {formatos.map((formato, i) => (
              <a
                key={formato.extensao}
                href={`${arquivo}.${formato.extensao}`}
                download
                onClick={() => trackCta(`baixar_${evento}_${formato.extensao}`, local)}
                className={
                  i === 0
                    ? "inline-flex items-center gap-2 rounded-control bg-ink px-5 py-2.5 text-[13.5px] font-medium text-paper hover:bg-ink/85"
                    : "inline-flex items-center gap-2 rounded-control border border-paper-border px-5 py-2.5 text-[13.5px] font-medium text-ink hover:border-ink/40"
                }
              >
                <Download className="h-4 w-4" /> {formato.rotulo}
              </a>
            ))}
          </div>
          <img
            src={`${arquivo}.jpg`}
            alt={previa.alt}
            width={previa.largura}
            height={previa.altura}
            className="h-auto w-full rounded-2xl border border-paper-border/80"
          />
        </div>
        <aside className="h-fit lg:sticky lg:top-28">{children}</aside>
      </div>
    </section>
  );
}
