import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FormDialog } from "@/components/FormDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvidencias, usePedirConfirmacao } from "@/hooks/useConfirmacoes";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateLocal } from "@/lib/businessDays";
import { formatDateTime } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import {
  useAtualizacoesCliente,
  useRetirarAtualizacao,
  useSalvarAtualizacao,
  type AtualizacaoCliente,
} from "@/pages/projetos/hooks/useAtualizacoesCliente";
import { montarRascunho, type RascunhoCliente } from "@/pages/projetos/lib/atualizacaoCliente";
import type { ProjetoDisciplinaDB } from "@/types/projetos";

/**
 * Atualização ao cliente (SPEC 184): a Pilar monta o texto com o que a equipe confirmou, a pessoa
 * revisa e publica no portal. Nada é publicado sozinho.
 */
export function AtualizacaoAoCliente({
  projetoId,
  disciplinas,
}: {
  projetoId: string;
  disciplinas: ProjetoDisciplinaDB[];
}) {
  const podeEditar = usePermissions().can("portal_cliente", "edit");
  const evidencias = useEvidencias(projetoId);
  const atualizacoes = useAtualizacoesCliente(projetoId);
  const retirar = useRetirarAtualizacao(projetoId);
  const [revisando, setRevisando] = useState(false);
  const [retirando, setRetirando] = useState<AtualizacaoCliente | null>(null);
  const [verTodas, setVerTodas] = useState(false);
  const sugestao = useMemo(
    () => (evidencias.data ? montarRascunho(disciplinas, evidencias.data, formatDateLocal(new Date())) : null),
    [disciplinas, evidencias.data]
  );

  const confirmarRetirada = async () => {
    try {
      await retirar.mutateAsync(retirando!.id);
      toast.success("Atualização retirada do portal");
    } catch (e) {
      toast.error("A atualização continua no portal", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
    setRetirando(null);
  };

  if (evidencias.isPending || atualizacoes.isPending) return <Esqueleto forma="lista" linhas={2} />;
  if (!sugestao || !atualizacoes.data) {
    return <p className="text-sm text-muted-foreground">Não foi possível carregar as atualizações ao cliente.</p>;
  }

  const { rascunho, publicadas } = atualizacoes.data;
  const visiveis = verTodas ? publicadas : publicadas.slice(0, 1);

  return (
    <section className="space-y-3" aria-label="Atualização ao cliente">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold">Atualização ao cliente</h2>
          <p className="text-sm text-muted-foreground">
            {rascunho
              ? "Há um rascunho guardado. O cliente ainda não vê."
              : "Texto montado com o que a equipe confirmou. Só aparece no portal depois que você publicar."}
          </p>
          <Cobertura sugestao={sugestao} />
        </div>
        {podeEditar && disciplinas.length > 0 && (
          <Button variant="brand" size="sm" onClick={() => setRevisando(true)}>
            Revisar e publicar
          </Button>
        )}
      </div>

      {visiveis.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {visiveis.map((a) => (
            <li key={a.id} className="space-y-2 p-4">
              <p className="text-xs text-muted-foreground">
                {`Publicada em ${formatDateTime(a.publicada_em)}`}
                {a.publicada_por_nome && ` por ${a.publicada_por_nome}`}
                {!a.retirada_em &&
                  (a.vista_em ? ` · aberta pelo cliente em ${formatDateTime(a.vista_em)}` : " · ainda não aberta")}
                {a.retirada_em && ` · retirada em ${formatDateTime(a.retirada_em)}`}
              </p>
              <p className={`whitespace-pre-line text-sm ${a.retirada_em ? "text-muted-foreground" : ""}`}>{a.texto}</p>
              {podeEditar && !a.retirada_em && (
                <Button variant="outline" size="sm" onClick={() => setRetirando(a)}>
                  Retirar do portal
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {publicadas.length > 1 && (
        <Button variant="ghost" size="sm" aria-expanded={verTodas} onClick={() => setVerTodas((v) => !v)}>
          {verTodas ? "Ver só a última" : `Ver as ${publicadas.length} últimas`}
        </Button>
      )}

      {revisando && (
        <RevisarDialog
          projetoId={projetoId}
          sugestao={sugestao}
          textoGuardado={rascunho?.texto ?? null}
          onClose={() => setRevisando(false)}
        />
      )}
      <ConfirmDialog
        open={!!retirando}
        onOpenChange={(open) => !open && setRetirando(null)}
        onConfirm={() => void confirmarRetirada()}
        title="Retirar do portal?"
        description="O cliente deixa de ver este texto. Ele continua no histórico do escritório."
        confirmText="Retirar"
      />
    </section>
  );
}

function Cobertura({ sugestao }: { sugestao: RascunhoCliente }) {
  if (!sugestao.iniciadas) return <p className="text-sm text-muted-foreground">Nenhuma disciplina iniciada ainda.</p>;
  const completa = sugestao.confirmadas === sugestao.iniciadas;
  return (
    <PontoStatus tom={completa ? "positive" : "warning"}>
      {`${sugestao.confirmadas} de ${sugestao.iniciadas} disciplinas iniciadas com situação confirmada`}
    </PontoStatus>
  );
}

function RevisarDialog({
  projetoId,
  sugestao,
  textoGuardado,
  onClose,
}: {
  projetoId: string;
  sugestao: RascunhoCliente;
  textoGuardado: string | null;
  onClose: () => void;
}) {
  const [texto, setTexto] = useState(textoGuardado ?? sugestao.texto);
  const salvar = useSalvarAtualizacao(projetoId);
  const vazio = !texto.trim();

  const enviar = async (publicar: boolean) => {
    try {
      await salvar.mutateAsync({ texto, publicar });
      toast.success(publicar ? "Atualização publicada no portal" : "Rascunho guardado");
      onClose();
    } catch (e) {
      toast.error(publicar ? "Atualização não publicada" : "Rascunho não guardado", {
        description: getRpcErrorMessage(e, "Tente de novo."),
      });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Atualização ao cliente"
      description="Confira e ajuste o texto. O cliente lê exatamente o que estiver aqui."
      submitLabel="Publicar no portal"
      onSubmit={() => void enviar(true)}
      isPending={salvar.isPending}
      submitDisabled={vazio}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="texto-ao-cliente">Texto ao cliente</Label>
          <Textarea
            id="texto-ao-cliente"
            rows={9}
            maxLength={4000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Custos, horas e margem ficam de fora.</p>
        </div>
        {sugestao.semConfirmacao.length > 0 && <SemConfirmacao disciplinas={sugestao.semConfirmacao} />}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={vazio || salvar.isPending}
            onClick={() => void enviar(false)}
          >
            Guardar rascunho
          </Button>
          {texto !== sugestao.texto && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setTexto(sugestao.texto)}>
              Refazer com a situação de hoje
            </Button>
          )}
        </div>
      </div>
    </FormDialog>
  );
}

/** Quem falta confirmar: dá para pedir daqui, sem perder o texto. */
function SemConfirmacao({ disciplinas }: { disciplinas: RascunhoCliente["semConfirmacao"] }) {
  const pedir = usePedirConfirmacao();
  const [pedidas, setPedidas] = useState<string[]>([]);

  const pedirPara = async (id: string) => {
    try {
      await pedir.mutateAsync(id);
      setPedidas((p) => [...p, id]);
    } catch (e) {
      toast.error("Pedido não enviado", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Sem situação confirmada</p>
      <ul className="space-y-1">
        {disciplinas.map((d) => (
          <li key={d.id} className="flex min-h-8 items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{d.nome}</span>
            {pedidas.includes(d.id) ? (
              <span className="text-xs text-muted-foreground">Pedido enviado</span>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Pedir confirmação de ${d.nome}`}
                disabled={pedir.isPending}
                onClick={() => void pedirPara(d.id)}
              >
                Pedir à equipe
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
