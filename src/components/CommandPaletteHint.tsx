import { Search } from "lucide-react";
import { teclaModificadora } from "@/lib/teclado";
import { ItemTrilho } from "@/components/menu/ItemTrilho";
import { abrirPaletaComandos } from "@/lib/paletaComandosEvento";

/**
 * Atalho ⌘K do menu: campo de busca no painel aberto, ícone no trilho quando ele está
 * recolhido. Fica em arquivo próprio (sem importar o cmdk) para não puxar o CommandPalette
 * para o bundle de entrada: o clique só dispara o evento que o Layout escuta.
 */
export function CommandPaletteHint({ variante = "painel" }: { variante?: "painel" | "trilho" }) {
  const combo = teclaModificadora() === "⌘" ? "⌘K" : "Ctrl+K";
  const nome = `Buscar e comandos (${combo})`;
  if (variante === "trilho") {
    return <ItemTrilho icon={Search} rotulo={nome} ativo={false} onClick={abrirPaletaComandos} />;
  }
  return (
    <button
      type="button"
      onClick={abrirPaletaComandos}
      aria-label={nome}
      title={nome}
      className="flex h-9 w-full items-center gap-2.5 rounded-md bg-surface-rail px-2.5 text-sm text-muted-foreground transition-colors hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Search size={18} aria-hidden />
      Buscar
      <kbd className="ml-auto font-sans text-xs">{combo}</kbd>
    </button>
  );
}
