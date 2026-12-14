import { PilarMark } from "@/components/motion/PilarMark";
import type { ProdutoConvidado } from "@/components/auth/produtos";

/** Marca do topo no Pilar Campo (capacete) e no Portal do Cliente (símbolo da Pilar). */
export function MarcaProduto({ produto }: { produto: ProdutoConvidado }) {
  return (
    <div className="flex items-center gap-3">
      {produto === "campo" ? (
        <img src="/icons/campo-capacete.png" alt="" width={46} height={32} className="h-8 w-auto" />
      ) : (
        <PilarMark variant="static" className="h-9 w-9 text-ink" />
      )}
      <span className="text-xl tracking-tight text-ink">
        {produto === "campo" ? "Pilar " : "Portal do "}
        <strong className="font-bold">{produto === "campo" ? "Campo" : "Cliente"}</strong>
      </span>
    </div>
  );
}
