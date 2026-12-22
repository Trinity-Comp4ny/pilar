import { Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { encerrarPrevia } from "@/hooks/useClienteAuth";

/** Faixa fixa enquanto o escritório vê o portal como o cliente (SPEC 200). */
export function FaixaPrevia({ cliente }: { cliente: string }) {
  const navigate = useNavigate();
  return (
    <div role="status" className="sticky top-0 z-30 bg-ink text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <Eye className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0">
            Você vê o que {cliente} vê. <span className="text-white/70">Só leitura.</span>
          </span>
        </p>
        <Button size="sm" variant="secondary" className="shrink-0" onClick={() => navigate(encerrarPrevia())}>
          Sair
        </Button>
      </div>
    </div>
  );
}
