import { CampoArquivo } from "@/components/arquivo/AreaDeSoltar";
import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { DesbloqueioNivel } from "@/components/trial/DesbloqueioNivel";
import { FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { useArquivoInicial } from "@/hooks/useArquivoInicial";
import { usePermissions } from "@/hooks/usePermissions";
import { analytics } from "@/lib/analytics";
import { formatDateLocal } from "@/lib/businessDays";
import type { CapacidadeErro } from "@/lib/capacidade";
import { baixarCsv, lerPlanilha } from "@/lib/planilha";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";
import { useImportarProjetos, useLerProposta, type ResultadoDaImportacao } from "../hooks/useImportarProjetos";
import {
  MODELO_PROJETOS_CSV,
  lerProjetosDaPlanilha,
  projetoDaProposta,
  type ProjetoLido,
} from "../lib/importarProjetos";
import { diagnosticar, type DiagnosticoDaImportacao as Diagnostico } from "../lib/diagnosticoDaImportacao";
import { ConferirPlanilha } from "./ConferirPlanilha";
import { ConferirProposta } from "./ConferirProposta";
import { DiagnosticoDaImportacao } from "./DiagnosticoDaImportacao";

const EH_PLANILHA = /\.(xlsx|xls|csv)$/i;
const MAX_PLANILHA = 5 * 1024 * 1024;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nomes dos projetos que já existem, para apontar repetidos. */
  existentes: string[];
  fluxos: FluxoDisciplinaTemplate[][];
  /** Planilha ou proposta já escolhida em outra tela: abre lida. */
  arquivoInicial?: File;
  onImportado?: () => void;
}

/** Trazer o que já existe (SPEC 202): planilha de projetos ou proposta em PDF. A pessoa confere e só então cria. */
export function ImportarProjetosDialog({ open, onOpenChange, existentes, fluxos, arquivoInicial, onImportado }: Props) {
  const { can, isAdmin } = usePermissions();
  const veValor = can("financeiro");
  const lerProposta = useLerProposta();
  const importar = useImportarProjetos(fluxos);
  const [lendo, setLendo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [origem, setOrigem] = useState<"planilha" | "proposta" | null>(null);
  const [projetos, setProjetos] = useState<ProjetoLido[]>([]);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [capacidade, setCapacidade] = useState<CapacidadeErro | null>(null);
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null);

  const limpar = () => {
    setErro(null);
    setOrigem(null);
    setProjetos([]);
    setMarcados(new Set());
    setDiagnostico(null);
  };

  const fechar = (v: boolean) => {
    if (!v) limpar();
    onOpenChange(v);
  };

  const escolher = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    limpar();
    setLendo(arquivo.name);
    const hoje = formatDateLocal(new Date());
    try {
      if (EH_PLANILHA.test(arquivo.name)) {
        if (arquivo.size > MAX_PLANILHA) throw new Error("Arquivo grande demais. O limite é 5 MB.");
        const celulas = await lerPlanilha(arquivo).catch(() => {
          throw new Error("Não deu para abrir essa planilha. Use .xlsx, .xls ou .csv.");
        });
        const lida = lerProjetosDaPlanilha(celulas, existentes, hoje);
        if (lida.erro) throw new Error(lida.erro);
        setProjetos(lida.projetos);
        setMarcados(new Set(lida.projetos.filter((p) => !p.repetido).map((p) => p.id)));
        setOrigem("planilha");
      } else {
        const projeto = projetoDaProposta(await lerProposta.mutateAsync(arquivo), existentes, hoje);
        setProjetos([projeto]);
        setMarcados(new Set([projeto.id]));
        setOrigem("proposta");
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para ler esse arquivo.");
    } finally {
      setLendo(null);
    }
  };

  useArquivoInicial(arquivoInicial, true, escolher);

  const alternar = (ids: string[], marcar: boolean) =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      ids.forEach((id) => (marcar ? novo.add(id) : novo.delete(id)));
      return novo;
    });

  const escolhidos = projetos.filter((p) => marcados.has(p.id));
  const total = escolhidos.length;

  const avisar = (r: ResultadoDaImportacao) => {
    const n = r.criados.length;
    const detalhes = [
      r.falhas.length > 0 && `Não entraram: ${r.falhas.map((f) => f.nome).join(", ")}.`,
      r.semCliente > 0 && `${r.semCliente} sem cliente ligado: escolha no projeto.`,
    ].filter(Boolean);
    if (n === 0 && r.falhas.length > 0) {
      toast.error("Nenhum projeto foi criado", { description: getSafeErrorMessage(r.falhas[0].erro) });
    } else if (n > 0) {
      const titulo = n === 1 ? "Projeto criado" : `${n} projetos criados`;
      if (detalhes.length > 0) toast.warning(titulo, { description: detalhes.join(" ") });
      else toast.success(titulo);
    }
  };

  const confirmar = async () => {
    try {
      const r = await importar.mutateAsync(escolhidos);
      analytics.track("projetos_importados", {
        origem: origem ?? "planilha",
        criados: r.criados.length,
        falhas: r.falhas.length,
        limite_atingido: Boolean(r.capacidade),
      });
      avisar(r);
      if (r.criados.length > 0) onImportado?.();
      // O que já entrou sai da lista: tentar de novo não duplica.
      const restam = projetos.filter((p) => !r.criados.includes(p.id));
      if (r.capacidade) {
        analytics.track("trial_limite_atingido", { recurso: r.capacidade.recurso, limite: r.capacidade.limite });
        setProjetos(restam);
        setCapacidade(r.capacidade);
      } else if (r.falhas.length > 0) setProjetos(restam);
      else {
        // Só a planilha traz vários projetos de uma vez; uma proposta sozinha não diz nada do escritório.
        const numeros = origem === "planilha" ? diagnosticar(escolhidos, formatDateLocal(new Date())) : null;
        if (numeros) setDiagnostico(numeros);
        else fechar(false);
      }
    } catch (e) {
      toast.error("Não foi possível criar os projetos", { description: getSafeErrorMessage(e) });
    }
  };

  const semNome = escolhidos.some((p) => !p.nome.trim());

  if (open && diagnostico) {
    return <DiagnosticoDaImportacao diagnostico={diagnostico} veValor={veValor} onFechar={() => fechar(false)} />;
  }

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={fechar}
        title="Trazer projetos"
        description="Envie uma planilha com vários projetos ou a proposta de um. Você confere antes de criar."
        size="lg"
        submitLabel={
          importar.isPending && total > 1
            ? `Criando ${Math.min(importar.feitos + 1, total)} de ${total}`
            : total > 1
              ? `Criar ${total} projetos`
              : "Criar projeto"
        }
        onSubmit={() => void confirmar()}
        isPending={importar.isPending}
        submitDisabled={total === 0 || semNome || lendo !== null}
      >
        <CampoArquivo
          accept=".xlsx,.xls,.csv,application/pdf,image/*"
          rotulo={origem || erro ? "Outro arquivo" : "Escolher arquivo"}
          nome="Planilha de projetos ou proposta"
          ajuda="Excel, CSV, PDF ou foto. A planilha é lida aqui no navegador. PDF e foto são lidos pela IA, usam créditos e não ficam guardados."
          ocupado={lendo !== null}
          disabled={importar.isPending}
          onArquivos={([a]) => void escolher(a)}
        />
        <div role="status" className="text-sm empty:hidden">
          {lendo ? (
            <p className="truncate font-medium">Lendo {lendo}</p>
          ) : erro ? (
            <p className="text-danger-strong">{erro}</p>
          ) : origem === "planilha" ? (
            <p className="font-medium">
              {projetos.length === 1 ? "1 projeto na planilha" : `${projetos.length} projetos na planilha`}
            </p>
          ) : origem === "proposta" ? (
            <p className="font-medium">Lido da proposta. Confira antes de criar.</p>
          ) : null}
        </div>
        {!origem && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => baixarCsv("modelo-projetos.csv", MODELO_PROJETOS_CSV)}
          >
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Modelo de planilha
          </Button>
        )}

        {origem === "planilha" && (
          <ConferirPlanilha projetos={projetos} marcados={marcados} onAlternar={alternar} veValor={veValor} />
        )}
        {origem === "proposta" && projetos[0] && (
          <ConferirProposta projeto={projetos[0]} onChange={(p) => setProjetos([p])} veValor={veValor} />
        )}
      </FormDialog>

      {capacidade && (
        <DesbloqueioNivel
          open
          onOpenChange={(o) => !o && setCapacidade(null)}
          recurso={capacidade.recurso}
          limite={capacidade.limite}
          isAdmin={isAdmin}
        />
      )}
    </>
  );
}
