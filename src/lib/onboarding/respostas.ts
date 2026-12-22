import type { Json } from "@/integrations/supabase/types";
import {
  FERRAMENTAS,
  PROJETOS_ATIVOS,
  RESPOSTAS_VAZIAS,
  VERSAO_QUESTIONARIO,
  dorPrincipalDe,
  ehDor,
  MAX_DORES,
  type Dor,
  type Ferramenta,
  type ProjetosAtivos,
  type RespostasOnboarding,
} from "@/lib/onboarding/dores";

import { FUNCOES, PORTES } from "@/lib/perfilEscritorio";
import { parseModulosOcultos } from "@/lib/features";
import { INICIOS, TIPOS_NEGOCIO, entregasDoTipo, obrasDoTipo } from "@/lib/onboarding/personalizacao";

/** Linha de `onboarding_respostas`, só com o que o app lê e escreve. */
export interface LinhaRespostas {
  versao: number;
  dores: string[];
  dor_principal: string | null;
  texto_livre: string | null;
  contexto: Json;
  etapa_atual: number;
  concluido_em: string | null;
}

/** Valida o que veio do banco na fronteira: nunca confia no shape cru. */
export function lerRespostas(linha: Partial<LinhaRespostas> | null | undefined): RespostasOnboarding {
  if (!linha) return { ...RESPOSTAS_VAZIAS };
  const dores = (linha.dores ?? []).filter(ehDor).slice(0, MAX_DORES);
  const principal = ehDor(linha.dor_principal) ? linha.dor_principal : null;
  const ctx =
    linha.contexto && typeof linha.contexto === "object" && !Array.isArray(linha.contexto) ? linha.contexto : {};
  const c = ctx as Record<string, unknown>;

  const apr = c.aprofundamento as { dor?: unknown; resposta?: unknown } | undefined;
  const projetos = PROJETOS_ATIVOS.find((p) => p.value === c.projetosAtivos)?.value;
  const ferramentas = Array.isArray(c.ferramentas)
    ? c.ferramentas.filter((f): f is Ferramenta => FERRAMENTAS.some((x) => x.value === f))
    : undefined;
  const tipoNegocio = TIPOS_NEGOCIO.find((t) => t.value === c.tipoNegocio)?.value;
  const entregas = Array.isArray(c.entregas)
    ? entregasDoTipo(tipoNegocio)
        .map((e) => e.value)
        .filter((e) => (c.entregas as unknown[]).includes(e))
    : undefined;
  const obras = Array.isArray(c.obras)
    ? obrasDoTipo(tipoNegocio)
        .map((o) => o.value)
        .filter((o) => (c.obras as unknown[]).includes(o))
    : undefined;
  const funcao = FUNCOES.find((f) => f.value === c.funcao)?.value;
  const porte = PORTES.find((p) => p.value === c.porte)?.value;
  const inicio = INICIOS.find((i) => i.value === c.inicio)?.value;
  // Rascunho de um questionário antigo: o número da tela não quer dizer a mesma coisa. Recomeça.
  const telaAntiga = linha.versao !== undefined && linha.versao !== VERSAO_QUESTIONARIO && !linha.concluido_em;

  return {
    dores,
    dorPrincipal: dorPrincipalDe(dores, principal),
    textoLivre: linha.texto_livre ?? "",
    contexto: {
      ...(apr && ehDor(apr.dor) && typeof apr.resposta === "string"
        ? { aprofundamento: { dor: apr.dor, resposta: apr.resposta } }
        : {}),
      ...(projetos ? { projetosAtivos: projetos as ProjetosAtivos } : {}),
      ...(ferramentas ? { ferramentas } : {}),
      ...(tipoNegocio ? { tipoNegocio } : {}),
      ...(entregas ? { entregas } : {}),
      ...(obras ? { obras } : {}),
      ...(funcao ? { funcao } : {}),
      ...(porte ? { porte } : {}),
      ...(inicio ? { inicio } : {}),
      ...(Array.isArray(c.modulosOcultos) ? { modulosOcultos: parseModulosOcultos(c.modulosOcultos) } : {}),
    },
    etapaAtual:
      !telaAntiga && Number.isInteger(linha.etapa_atual) && (linha.etapa_atual ?? 0) >= 1
        ? (linha.etapa_atual as number)
        : 1,
    concluidoEm: linha.concluido_em ?? null,
  };
}

/** O que gravar em `onboarding_respostas` (sem user_id e empresa_id, que o hook acrescenta). */
export function paraLinha(r: RespostasOnboarding) {
  const dores: Dor[] = r.dores.slice(0, MAX_DORES);
  return {
    versao: VERSAO_QUESTIONARIO,
    dores,
    dor_principal: dorPrincipalDe(dores, r.dorPrincipal),
    texto_livre: r.textoLivre.trim() ? r.textoLivre.trim().slice(0, 1000) : null,
    contexto: r.contexto as Json,
    etapa_atual: r.etapaAtual,
    concluido_em: r.concluidoEm,
  };
}
