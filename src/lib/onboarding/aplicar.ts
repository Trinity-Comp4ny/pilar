import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { monitoring } from "@/lib/monitoring";
import { parseModulosOcultos, type FeatureModuleId as ModuleId } from "@/lib/features";
import type { RespostasOnboarding } from "@/lib/onboarding/dores";
import { criarProjetoDeExemplo } from "@/lib/onboarding/criarExemplo";
import {
  fluxoDoExemplo,
  montarFluxo,
  montarFluxosDeObra,
  montarPainel,
  ocultosSugeridos,
} from "@/lib/onboarding/personalizacao";

type Parte = "menu" | "painel" | "fluxo" | "fluxo_obra" | "exemplo" | "funcao";

async function tentar(parte: Parte, falhas: Parte[], fn: () => Promise<{ error: unknown } | null>) {
  try {
    const r = await fn();
    if (r?.error) throw r.error;
  } catch (e) {
    falhas.push(parte);
    monitoring.captureException(e, { contexto: "onboarding_personalizacao", parte });
  }
}

/** Início do convidado pela função dele (SPEC 194). Se falhar, vale o painel padrão: não trava a entrada. */
export async function aplicarPainelDoConvidado(funcao: string, modulosOcultos: unknown): Promise<void> {
  const painel = montarPainel({ dores: [], funcao, ocultos: parseModulosOcultos(modulosOcultos) });
  if (painel.length === 0) return;
  await tentar(
    "painel",
    [],
    async () => await supabase.rpc("set_painel_layout", { p_layout: painel as unknown as Json })
  );
}

/**
 * Grava o que as respostas mudam no app (SPEC 194): menu da empresa, Início do dono, primeiro
 * fluxo, projeto de exemplo e função. Cada parte é independente: uma que falhe não impede a pessoa de entrar.
 */
export async function aplicarPersonalizacao(
  r: RespostasOnboarding,
  empresaId: string,
  userId: string
): Promise<{ falhas: Parte[]; ocultos: ModuleId[]; exemploId: string | null }> {
  const { tipoNegocio, funcao, porte, entregas = [], obras = [], modulosOcultos } = r.contexto;
  const ocultos = modulosOcultos ?? ocultosSugeridos(tipoNegocio);
  const painel = montarPainel({ dores: r.dores, funcao, porte, ocultos });
  const fluxo = ocultos.includes("projetos") ? null : montarFluxo(tipoNegocio, entregas);
  const fluxosDeObra = ocultos.includes("obras") ? [] : montarFluxosDeObra(tipoNegocio, obras);
  const exemplo = ocultos.includes("projetos") ? null : fluxoDoExemplo(tipoNegocio, entregas);
  const falhas: Parte[] = [];
  let exemploId: string | null = null;

  await Promise.all([
    tentar(
      "menu",
      falhas,
      async () =>
        await supabase.rpc("set_modulos_ocultos", {
          p_alvo: "empresa",
          // A RPC ignora o usuário quando o alvo é a empresa; o uuid nulo só preenche a assinatura.
          p_usuario_id: "00000000-0000-0000-0000-000000000000",
          p_modulos: ocultos,
        })
    ),
    painel.length > 0 &&
      tentar(
        "painel",
        falhas,
        async () => await supabase.rpc("set_painel_layout", { p_layout: painel as unknown as Json })
      ),
    funcao && tentar("funcao", falhas, async () => await supabase.from("profiles").update({ funcao }).eq("id", userId)),
    fluxo &&
      tentar("fluxo", falhas, async () => {
        // Só cria o primeiro: quem repete o fim do onboarding (ou já tem fluxo) não ganha cópia.
        const { data, error } = await supabase
          .from("fluxos_disciplinas")
          .select("id")
          .eq("empresa_id", empresaId)
          .is("deleted_at", null)
          .limit(1);
        if (error) return { error };
        if ((data ?? []).length > 0) return null;
        return await supabase.from("fluxos_disciplinas").insert({
          nome: fluxo.nome,
          descricao: fluxo.descricao,
          etapas: fluxo.disciplinas as unknown as Json,
        } as never);
      }),
    fluxosDeObra.length > 0 &&
      tentar("fluxo_obra", falhas, async () => {
        const { data, error } = await supabase
          .from("fluxos_obra")
          .select("id")
          .eq("empresa_id", empresaId)
          .is("deleted_at", null)
          .limit(1);
        if (error) return { error };
        if ((data ?? []).length > 0) return null;
        return await supabase.from("fluxos_obra").insert(
          fluxosDeObra.map(({ nome, descricao, estrutura }) => ({
            empresa_id: empresaId,
            nome,
            descricao,
            estrutura: estrutura as unknown as Json,
          }))
        );
      }),
    exemplo &&
      tentar("exemplo", falhas, async () => {
        exemploId = await criarProjetoDeExemplo(exemplo.disciplinas, empresaId);
        return null;
      }),
  ]);

  return { falhas, ocultos, exemploId };
}
