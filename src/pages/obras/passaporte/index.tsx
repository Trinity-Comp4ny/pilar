import { lazy, Suspense } from "react";
import { useParams } from "react-router-dom";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PilarPage } from "@/components/PilarPage";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useObra } from "@/pages/obras/hooks/useObras";
import { usePassaporte } from "./usePassaporte";

const Montagem = lazy(() => import("./Montagem").then((m) => ({ default: m.Montagem })));

export default function PassaportePage() {
  const { id = "" } = useParams<{ id: string }>();
  const { data: obra, isLoading: carregandoObra } = useObra(id);
  const { data: dados, isLoading, isError, refetch } = usePassaporte(id);
  usePageTitle(obra ? `Passaporte · ${obra.nome}` : "Passaporte da obra");

  const breadcrumbs = [
    { label: "Obras", to: "/obras" },
    ...(obra ? [{ label: obra.nome, to: `/obras/${obra.id}?tab=relatorios` }] : []),
  ];
  const carregando = (
    <PilarPage title="Passaporte da obra" breadcrumbs={breadcrumbs}>
      <Esqueleto forma="detalhe" label="Carregando o passaporte" />
    </PilarPage>
  );
  if (obra && dados)
    return (
      <Suspense fallback={carregando}>
        <Montagem obra={obra} dados={dados} breadcrumbs={breadcrumbs} />
      </Suspense>
    );
  if (carregandoObra || isLoading) return carregando;

  return (
    <PilarPage title="Passaporte da obra" breadcrumbs={breadcrumbs}>
      {isError ? (
        <div role="alert" className="space-y-3 text-sm text-ink-soft">
          <p>Não deu para carregar o passaporte.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Esta obra não existe ou foi removida.</p>
      )}
    </PilarPage>
  );
}
