import { useState } from "react";
import { UserPlus, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { AcessoPortalDialog } from "@/components/portal/AcessoPortalDialog";
import { useVerComoCliente } from "@/components/portal/useVerComoCliente";
import { SolicitacoesDoCliente } from "@/components/portal/SolicitacoesDoCliente";
import { useAcessosPortal } from "@/hooks/useAcessoPortal";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTime } from "@/lib/format";
import { useClienteDaObra } from "@/pages/obras/hooks/useClienteDaObra";
import { ObraAcessosTab } from "./ObraAcessosTab";

interface Props {
  obraId: string;
  empresaId?: string;
  clienteId: string | null;
  projetoId: string | null;
  canEdit: boolean;
  /** Conversa e pedidos ao cliente só existem em obra por administração. */
  comPedidos: boolean;
}

function PortalDoCliente({
  obraId,
  clienteId,
  projetoId,
  comPedidos,
}: Pick<Props, "obraId" | "clienteId" | "projetoId" | "comPedidos">) {
  const verComoCliente = useVerComoCliente();
  const { data: cliente, isLoading: buscandoCliente, isError } = useClienteDaObra(clienteId, projetoId);
  const { data: acessos = [], isLoading: buscandoAcessos, isError: erroAcessos } = useAcessosPortal(cliente?.id);
  const [aberto, setAberto] = useState(false);

  return (
    <section className="space-y-3" aria-labelledby="obra-portal">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="obra-portal" className="text-sm font-semibold">
            Portal do cliente
          </h2>
          <p className="text-sm text-muted-foreground">
            Quem entra no portal vê todos os projetos e obras de {cliente?.nome ?? "um mesmo cliente"}.
          </p>
        </div>
        {cliente && (
          <div className="flex flex-wrap gap-2">
            {verComoCliente.pode && (
              <Button
                variant="ghost"
                size="sm"
                loading={verComoCliente.abrindo}
                // Obra fechada (sem administração) não aparece no portal: abre no início.
                onClick={() =>
                  void verComoCliente.abrir(cliente.id, comPedidos ? `/cliente/obra/${obraId}` : undefined)
                }
              >
                <Eye className="mr-1.5 h-4 w-4" />
                Ver como o cliente
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setAberto(true)}>
              <UserPlus className="mr-1.5 h-4 w-4" />
              {acessos.length ? "Gerenciar acessos" : "Dar acesso"}
            </Button>
          </div>
        )}
      </div>

      {buscandoCliente || buscandoAcessos ? (
        <Esqueleto linhas={2} label="Carregando acessos ao portal" />
      ) : isError || erroAcessos ? (
        <p className="text-sm text-danger-strong">Não foi possível carregar os acessos ao portal.</p>
      ) : !cliente ? (
        <p className="text-sm text-muted-foreground">Informe o cliente em Editar obra para dar acesso.</p>
      ) : acessos.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ninguém tem acesso ainda.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card" aria-label="Acessos ao portal">
          {acessos.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{a.nome || cliente.nome}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {a.email}
                  {a.ultimoAcesso ? ` · último acesso ${formatDateTime(a.ultimoAcesso)}` : ""}
                </p>
              </div>
              <PontoStatus tom={a.status === "ativo" ? "done" : "warning"}>
                {a.status === "ativo" ? "Acesso ativo" : "Convite pendente"}
              </PontoStatus>
            </li>
          ))}
        </ul>
      )}

      {cliente && (
        <AcessoPortalDialog
          open={aberto}
          onOpenChange={setAberto}
          clienteId={cliente.id}
          clienteNome={cliente.nome}
          clienteEmail={cliente.email}
          empresaId={cliente.empresaId}
        />
      )}
    </section>
  );
}

/** Aba "Cliente e acessos": quem vê o portal, quem registra pelo Campo e o que espera resposta do cliente. */
export function ObraClienteTab({ obraId, empresaId, clienteId, projetoId, canEdit, comPedidos }: Props) {
  const { isAdmin, role } = usePermissions();
  const podeDarPortal = isAdmin || role === "coordenador";

  return (
    <div className="space-y-8">
      {podeDarPortal && (
        <PortalDoCliente obraId={obraId} clienteId={clienteId} projetoId={projetoId} comPedidos={comPedidos} />
      )}
      {canEdit && (
        <section className="space-y-3" aria-labelledby="obra-campo">
          <div>
            <h2 id="obra-campo" className="text-sm font-semibold">
              Equipe no Pilar Campo
            </h2>
            <p className="text-sm text-muted-foreground">Quem registra o dia da obra pelo celular.</p>
          </div>
          <ObraAcessosTab obraId={obraId} empresaId={empresaId} canEdit={canEdit} />
        </section>
      )}
      {comPedidos && <SolicitacoesDoCliente obraId={obraId} projetoDaObra={projetoId} />}
    </div>
  );
}
