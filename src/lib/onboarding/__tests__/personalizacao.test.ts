import { describe, expect, it } from "vitest";
import { PODE_FIXAR, POR_ID } from "@/pages/inicio/painel/catalogo";
import { DORES } from "@/lib/onboarding/dores";
import { montarPlano } from "@/lib/onboarding/plano";
import { FUNCOES, PORTES } from "@/lib/perfilEscritorio";
import {
  BLOCOS,
  FIXAVEIS,
  INICIOS,
  ROTA_TRAZER,
  TIPOS_NEGOCIO,
  blocosDoInicio,
  diasDoFluxo,
  doresOferecidas,
  entregasDoTipo,
  iniciosOferecidos,
  modulosVisiveis,
  montarFluxo,
  montarPainel,
  ocultosSugeridos,
  primeiroPasso,
} from "@/lib/onboarding/personalizacao";
import { moduleOfFeature, type FeatureKey } from "@/lib/features";

const moduloDoBloco = (id: string) => {
  const feature = POR_ID.get(id)?.feature;
  return feature ? moduleOfFeature(feature as FeatureKey) : null;
};

describe("blocos do Início", () => {
  it("todo bloco existe no catálogo, com o mesmo título e aceitando meia largura", () => {
    for (const [id, bloco] of Object.entries(BLOCOS)) {
      const def = POR_ID.get(id);
      expect(def, id).toBeDefined();
      expect(def?.secao, id).toBe(bloco.secao);
      expect(def?.titulo, id).toBe(bloco.titulo);
      expect(def?.tamanhos, id).toContain("meia");
    }
  });

  it("a função de cada bloco no catálogo pertence aos módulos declarados aqui", () => {
    for (const [id, bloco] of Object.entries(BLOCOS)) {
      const modulo = moduloDoBloco(id);
      if (modulo) expect(bloco.modulos, id).toContain(modulo);
    }
  });

  it("nunca mostra bloco de módulo oculto, repetido ou além de 6", () => {
    for (const tipo of TIPOS_NEGOCIO)
      for (const f of FUNCOES)
        for (const p of PORTES) {
          const ocultos = ocultosSugeridos(tipo.value);
          const dores = doresOferecidas(ocultos)
            .map((d) => d.value)
            .slice(0, 3);
          const ids = blocosDoInicio({ dores, funcao: f.value, porte: p.value, ocultos });
          expect(ids.length).toBeLessThanOrEqual(6);
          expect(new Set(ids).size).toBe(ids.length);
          for (const id of ids) expect(BLOCOS[id].modulos.some((m) => ocultos.includes(m))).toBe(false);
        }
  });

  it("dinheiro só entra se a pessoa escolheu uma dor de dinheiro ou é do financeiro (ADR 0038)", () => {
    const temDinheiro = (ids: string[]) => ids.some((id) => id.startsWith("fin_"));
    expect(temDinheiro(blocosDoInicio({ dores: ["prazos"], funcao: "socio", porte: "40+", ocultos: [] }))).toBe(false);
    expect(temDinheiro(blocosDoInicio({ dores: ["lucro_projeto"], ocultos: [] }))).toBe(true);
    expect(temDinheiro(blocosDoInicio({ dores: [], funcao: "financeiro", ocultos: [] }))).toBe(true);
  });

  it("fixa no topo só o que o painel deixa fixar, no máximo dois", () => {
    expect(new Set(FIXAVEIS)).toEqual(PODE_FIXAR);
    const layout = montarPainel({ dores: ["prazos", "propostas", "financeiro"], ocultos: [] });
    expect(layout.filter((i) => i.z === "topo").map((i) => i.w)).toEqual(["gestao_propostas_numeros", "fin_mes"]);
  });

  it("a ordem é a que o Início desenha: fixos e depois a grade por módulo", () => {
    expect(blocosDoInicio({ dores: ["prazos", "propostas"], ocultos: ["obras"] })).toEqual([
      "gestao_propostas_numeros",
      "projetos_numeros",
      "gestao_funil",
      "projetos_prazos_15",
      "projetos_pontualidade",
    ]);
  });

  it("com 3 dores, todas têm pelo menos um bloco", () => {
    const ids = blocosDoInicio({ dores: ["prazos", "obra", "equipe"], ocultos: [] });
    expect(ids).toEqual(expect.arrayContaining(["projetos_prazos_15", "obras_rdo", "gestao_carga_equipe"]));
  });

  it("sem resposta não há layout a gravar", () => {
    expect(montarPainel({ dores: [], ocultos: [] })).toEqual([]);
  });

  it("toda dor oferecida muda alguma coisa no Início", () => {
    for (const tipo of TIPOS_NEGOCIO) {
      const ocultos = ocultosSugeridos(tipo.value);
      for (const d of doresOferecidas(ocultos))
        expect(blocosDoInicio({ dores: [d.value], ocultos }).length, `${tipo.value}/${d.value}`).toBeGreaterThan(0);
    }
    expect(DORES.length).toBeGreaterThan(0);
  });
});

describe("primeiro fluxo", () => {
  it("projeto: arquitetura antes, as demais em paralelo", () => {
    expect(
      montarFluxo("projeto", ["estrutural", "arquitetura", "instalacoes"])?.disciplinas.map((d) => d.ordem)
    ).toEqual([1, 2, 2]);
  });
  it("sem arquitetura, tudo começa junto", () => {
    expect(montarFluxo("projeto", ["estrutural", "instalacoes"])?.disciplinas.map((d) => d.ordem)).toEqual([1, 1]);
  });
  it("sob medida é sequência, na ordem do trabalho e não do clique", () => {
    expect(montarFluxo("sob_medida", ["instalacao", "medicao"])?.disciplinas).toMatchObject([
      { nome: "Medição", ordem: 1 },
      { nome: "Instalação", ordem: 2 },
    ]);
  });
  it("o prazo soma as etapas em sequência e, em cada uma, conta a disciplina mais longa", () => {
    const so = (e: string) => diasDoFluxo(montarFluxo("projeto", [e])!);
    expect(diasDoFluxo(montarFluxo("projeto", ["arquitetura", "estrutural", "instalacoes"])!)).toBe(
      so("arquitetura") + Math.max(so("estrutural"), so("instalacoes"))
    );
  });
  it("só obra não tem fluxo", () => {
    expect(entregasDoTipo("obra")).toEqual([]);
    expect(montarFluxo("obra", ["estrutural"])).toBeNull();
  });
});

describe("por onde começar", () => {
  it("não oferece começo de módulo oculto", () => {
    expect(iniciosOferecidos(["obras"]).map((i) => i.value)).not.toContain("obra");
    expect(iniciosOferecidos(["projetos"]).map((i) => i.value)).not.toContain("projeto");
  });

  it("todo começo leva a um passo que existe e que não está atrás de módulo oculto", () => {
    for (const tipo of TIPOS_NEGOCIO) {
      const ocultos = ocultosSugeridos(tipo.value);
      for (const i of iniciosOferecidos(ocultos)) {
        const passo = primeiroPasso(i.value);
        // Os dois abrem uma tela própria, não um passo do checklist.
        if (i.value === "explorar" || i.value === "trazer") {
          expect(passo).toBeNull();
          continue;
        }
        expect(passo, i.value).not.toBeNull();
        const modulo = passo?.feature ? moduleOfFeature(passo.feature as FeatureKey) : null;
        if (modulo) expect(modulosVisiveis(ocultos), `${tipo.value}/${i.value}`).toContain(modulo);
      }
    }
    expect(INICIOS).toHaveLength(6);
    expect(ROTA_TRAZER).toMatch(/^\/projetos\?/);
    expect(iniciosOferecidos(["projetos"]).map((i) => i.value)).not.toContain("trazer");
  });
});

describe("plano com módulos ocultos", () => {
  it("não lista passo nem objetivo de módulo fora do menu, e inclui o começo escolhido", () => {
    const plano = montarPlano({ dores: ["prazos"], dorPrincipal: "prazos", inicio: "obra", ocultos: ["projetos"] });
    const chaves = plano.passos.map((p) => p.key);
    expect(chaves).toContain("obra");
    expect(chaves).not.toContain("projeto");
    expect(chaves).not.toContain("fluxo");
    expect(plano.objetivo).toBe("obras");
  });

  it("trazer de um arquivo põe o projeto no plano", () => {
    const plano = montarPlano({ dores: ["financeiro"], dorPrincipal: "financeiro", inicio: "trazer" });
    expect(plano.passos.map((p) => p.key)).toContain("projeto");
  });
});
