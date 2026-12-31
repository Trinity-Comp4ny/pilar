import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";
import { type AppDeIa, type Area, type Cadastro, CADASTROS, type Conexao, type Dominio } from "./appsDeIa";

export type Linha = {
  area: Area;
  nome: string;
  /** Permissões de escrita que o nível "Editar" liga. */
  escrita: Dominio[];
  /** Módulo de acesso da pessoa que libera a edição. */
  modulo: string;
  nota?: string;
  semConsulta?: boolean;
};

const linha = (area: Area, nome: string, modulo: string, extra: Partial<Linha> = {}): Linha => ({
  area,
  nome,
  modulo,
  escrita: [area],
  ...extra,
});

export const GRUPOS: { nome: string; linhas: Linha[] }[] = [
  {
    nome: "Comercial",
    linhas: [
      linha("leads", "Leads", "leads"),
      linha("clientes", "Clientes", "clientes"),
      linha("propostas", "Propostas", "propostas"),
    ],
  },
  {
    nome: "Projetos",
    linhas: [
      linha("projetos", "Projetos", "projetos", { escrita: ["projetos", "novos_projetos"] }),
      linha("tarefas", "Tarefas", "projetos"),
      linha("disciplinas", "Disciplinas", "projetos"),
      // O conector ainda não lê documentos: só faz sentido desligado ou editando.
      linha("documentos", "Documentos", "projetos", { semConsulta: true }),
    ],
  },
  {
    nome: "Obras e equipe",
    linhas: [
      linha("obras", "Obras e compras", "obras"),
      linha("pessoas", "Pessoas", "pessoas", { nota: "Cadastro novo você aprova na Pilar" }),
    ],
  },
  {
    nome: "Financeiro",
    linhas: [
      linha("apoio_financeiro", "Fornecedores e categorias", "financeiro"),
      linha("financeiro", "Lançamentos e baixas", "financeiro", { nota: "Você aprova cada um na Pilar" }),
    ],
  },
];
export const LINHAS = GRUPOS.flatMap((g) => g.linhas);

const cadastro = (dominio: Dominio): dominio is Cadastro => (CADASTROS as readonly string[]).includes(dominio);
const ligado = (c: Conexao, dominio: Dominio) => (cadastro(dominio) ? c.cadastros[dominio] : c[dominio]);

/** 0 sem acesso, 1 consultar, 2 editar; null quando não deu para ler. */
export function nivelDe(c: Conexao, l: Linha): number | null {
  const escrita = l.escrita.map((d) => ligado(c, d));
  if (c.bloqueios === null || escrita.some((v) => v === null)) return null;
  if (c.bloqueios.includes(l.area)) return 0;
  if (escrita.some(Boolean)) return 2;
  return l.semConsulta ? 0 : 1;
}

async function definir(clientId: string, dominio: Dominio, permitir: boolean) {
  const { error, data } = cadastro(dominio)
    ? await supabase.rpc("mcp_acao_definir_permissao", {
        p_client_id: clientId,
        p_dominio: dominio,
        p_permitir: permitir,
      })
    : await supabase.rpc(`mcp_${dominio}_definir_permissao`, { p_client_id: clientId, p_permitir: permitir });
  if (error || data !== permitir) throw error ?? new Error("Permissão não alterada");
}

export function useNiveis(app: AppDeIa, onMudou: () => Promise<unknown>) {
  const { can, isImpersonating, isAdmin } = usePermissions();
  const [salvando, setSalvando] = useState(false);

  /** Escritas da linha que esta pessoa pode ligar. Projetos e tarefas só o admin. */
  const liberadas = (l: Linha) =>
    isImpersonating || !can(l.modulo as Parameters<typeof can>[0], "edit")
      ? []
      : l.escrita.filter((d) => isAdmin || (d !== "projetos" && d !== "tarefas"));
  const pode = (l: Linha) => liberadas(l).length > 0 && (l.area !== "tarefas" || app.atual.projetos === true);

  const mudar = async (linhas: Linha[], nivel: number) => {
    setSalvando(true);
    const conexoes = [app.atual, ...app.antigas];
    let falhou = false;
    let projetos = app.atual.projetos === true;
    // Desligar vale para todas as conexões do app; ligar, só para a atual.
    const desligar = async (dominio: Dominio) => {
      for (const c of conexoes) if (ligado(c, dominio)) await definir(c.id, dominio, false);
    };
    try {
      const alvos = linhas.map((l) => l.area);
      const { error } = await supabase.rpc("mcp_consulta_bloquear", {
        p_client_id: app.atual.id,
        p_dominios: alvos,
        p_bloquear: nivel === 0,
      });
      if (error) throw error;
      for (const l of linhas) {
        try {
          if (nivel < 2) {
            // Tarefas dependem de projetos: saem juntas.
            if (l.area === "projetos") await desligar("tarefas");
            for (const d of l.escrita) await desligar(d);
            if (l.area === "projetos") projetos = false;
          } else if (l.area !== "tarefas" || projetos) {
            for (const d of liberadas(l)) {
              await definir(app.atual.id, d, true);
              if (d === "projetos") projetos = true;
            }
          }
        } catch {
          falhou = true;
        }
      }
    } catch {
      falhou = true;
    } finally {
      await onMudou();
      setSalvando(false);
    }
    if (falhou)
      toast.error("Não foi possível atualizar a conexão", { description: "Confira as permissões e tente novamente." });
    else toast.success("Conexão atualizada");
  };

  return { pode, mudar, salvando };
}
