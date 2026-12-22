import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { monitoring } from "@/lib/monitoring";
import { parseModulosOcultos, type FeatureModuleId as ModuleId } from "@/lib/features";
import type { RespostasOnboarding } from "@/lib/onboarding/dores";
import { montarFluxo, montarPainel, ocultosSugeridos } from "@/lib/onboarding/personalizacao";

type Parte = "menu" | "painel" | "fluxo" | "funcao";

async function tentar(parte: Parte, falhas: Parte[], fn: () => Promise<{ error: unknown } | null>) {
  try {
    const r = await fn();
    if (r?.error) throw r.error;
  } catch (e) {
    falhas.push(parte);
    monitoring.captureException(e, { contexto: "onboarding_personalizacao", parte });
  }
}

/** Início do convidado pela função dele (SPEC 177). Se falhar, vale o painel padrão: não trava a entrada. */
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
 * Grava o que as respostas mudam no app (SPEC 177): menu da empresa, Início do dono, primeiro
 * fluxo e função. Cada parte é independente: uma que falhe não impede a pessoa de entrar.
 */
export async function aplicarPersonalizacao(
  r: RespostasOnboarding,
  empresaId: string,
  userId: string
): Promise<{ falhas: Parte[]; ocultos: ModuleId[] }> {
  const { tipoNegocio, funcao, porte, entregas = [], modulosOcultos } = r.contexto;
  const ocultos = modulosOcultos ?? ocultosSugeridos(tipoNegocio);
  const painel = montarPainel({ dores: r.dores, funcao, porte, ocultos });
  const fluxo = ocultos.includes("projetos") ? null : montarFluxo(tipoNegocio, entregas);
  const falhas: Parte[] = [];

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
  ]);

  return { falhas, ocultos };
}
