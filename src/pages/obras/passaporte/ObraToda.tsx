import { useState } from "react";
import { ImageIcon, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getSafeErrorMessage } from "@/lib/safeError";
import { Bloco, BlocoDeItens } from "./Blocos";
import type { DadosPassaporte } from "@/lib/passaporte/conteudo";
import { EscolherFotos } from "./EscolherFotos";
import { useFotosAssinadas, type EdicaoDoPassaporte } from "./useEditarPassaporte";

interface Props {
  obraId: string;
  dados: DadosPassaporte;
  edicao: EdicaoDoPassaporte;
  canEdit: boolean;
}

/** O que não é de um ambiente só: capa, quem fez, garantias e manutenção gerais. */
export function ObraToda({ obraId, dados, edicao, canEdit }: Props) {
  const [escolhendo, setEscolhendo] = useState(false);
  const capa = dados.fotos.find((f) => !f.ambiente_id);
  const { data: urls } = useFotosAssinadas(capa ? [capa.path] : []);
  const url = capa && urls?.get(capa.path);
  const doBloco = { ambienteId: null, dados, edicao, canEdit };

  const tirarCapa = () =>
    capa &&
    edicao.excluir.mutate(
      { tabela: "obra_passaporte_foto", id: capa.id },
      {
        onError: (e) =>
          toast.error("Não foi possível tirar a capa", { description: getSafeErrorMessage(e, "Tente de novo.") }),
      }
    );

  const trazer = () =>
    edicao.trazerQuemFez.mutate(undefined, {
      onSuccess: (n) =>
        n
          ? toast.success(n === 1 ? "1 fornecedor adicionado" : `${n} fornecedores adicionados`)
          : toast.info("Nenhum fornecedor novo nas etapas desta obra"),
      onError: (e) =>
        toast.error("Não foi possível trazer os fornecedores", {
          description: getSafeErrorMessage(e, "Tente de novo."),
        }),
    });

  return (
    <div className="space-y-4">
      <Bloco
        titulo="Foto da capa"
        acoes={
          canEdit && (
            <>
              {capa && (
                <Button variant="ghost" size="sm" onClick={tirarCapa} disabled={edicao.excluir.isPending}>
                  Tirar
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setEscolhendo(true)}>
                <ImageIcon className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {capa ? "Trocar" : "Escolher foto"}
              </Button>
            </>
          )
        }
      >
        {capa ? (
          <div className="aspect-[182/86] max-w-xl overflow-hidden rounded-md border border-border bg-surface-muted">
            {url && <img src={url} alt="Foto da capa" className="h-full w-full object-cover" />}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sem foto, a capa sai só com o nome e os dados da obra.</p>
        )}
      </Bloco>

      <BlocoDeItens
        {...doBloco}
        tipo="equipe"
        vazio="Quem o dono da obra procura para cada serviço. O responsável pela obra já entra sozinho."
        acaoExtra={
          <Button variant="outline" size="sm" onClick={trazer} loading={edicao.trazerQuemFez.isPending}>
            <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Trazer das etapas
          </Button>
        }
      />
      <BlocoDeItens {...doBloco} tipo="garantia" vazio="Garantias que valem para a obra toda, como a do telhado." />
      <BlocoDeItens {...doBloco} tipo="manutencao" vazio="Cuidados com a casa toda, como limpar a caixa de gordura." />

      {escolhendo && (
        <EscolherFotos
          obraId={obraId}
          titulo="Foto da capa"
          uma
          usadas={capa ? [capa.path] : []}
          onEscolher={([foto]) => edicao.definirCapa.mutateAsync(foto)}
          salvando={edicao.definirCapa.isPending}
          onFechar={() => setEscolhendo(false)}
        />
      )}
    </div>
  );
}
