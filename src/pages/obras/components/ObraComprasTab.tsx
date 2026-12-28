import { useState } from "react";
import { Package, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ObraCotacoesTab } from "./ObraCotacoesTab";
import { ObraEstoqueTab } from "./ObraEstoqueTab";

interface Props {
  obraId: string;
  canEdit: boolean;
  /** Cada parte segue a própria sub-feature da empresa: quem só tem uma vê só ela. */
  comCotacoes: boolean;
  comEstoque: boolean;
}

/** Compras da obra: pedidos, cotações com o comparativo ao lado e, embaixo, o estoque do canteiro. */
export function ObraComprasTab({ obraId, canEdit, comCotacoes, comEstoque }: Props) {
  const [busca, setBusca] = useState("");
  const [novaCotacao, setNovaCotacao] = useState(false);
  const [novoMovimento, setNovoMovimento] = useState(false);
  const rotuloBusca = !comEstoque ? "Buscar cotação" : !comCotacoes ? "Buscar material" : "Buscar material ou cotação";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder={rotuloBusca}
            aria-label={rotuloBusca}
            className="h-9 pl-9"
          />
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            {comEstoque && (
              <Button variant="outline" size="sm" onClick={() => setNovoMovimento(true)}>
                <Package className="mr-1.5 h-4 w-4" />
                Registrar movimento
              </Button>
            )}
            {comCotacoes && (
              <Button variant="outline" size="sm" onClick={() => setNovaCotacao(true)}>
                <Plus className="mr-1.5 h-4 w-4" />
                Nova cotação
              </Button>
            )}
          </div>
        )}
      </div>
      {comCotacoes && (
        <ObraCotacoesTab
          obraId={obraId}
          canEdit={canEdit}
          busca={busca}
          criando={novaCotacao}
          aoFecharCriacao={() => setNovaCotacao(false)}
        />
      )}
      {comEstoque && (
        <ObraEstoqueTab
          obraId={obraId}
          canEdit={canEdit}
          busca={busca}
          criando={novoMovimento}
          aoFecharCriacao={() => setNovoMovimento(false)}
        />
      )}
    </div>
  );
}
