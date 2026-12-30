/**
 * Contas do painel do Ultra (SPEC 223). Os números vêm de `ops_receita` e
 * `ops_saude_empresas`; aqui só se escolhe quem aparece e com que frase.
 */
import type { Receita, SaudeEmpresa } from "./time/api";
import {
  linkWhatsApp,
  mensagemAtraso,
  mensagemPoucoUso,
  mensagemSemAcesso,
  mensagemTesteVencendo,
  quandoVence,
  tendenciaNota,
} from "./time/lib";
import type { CustosIa } from "./custos";

export type LinhaContato = {
  id: string;
  nome: string;
  motivo: string;
  /** Null quando o dono não tem telefone no cadastro: a linha leva para a empresa. */
  whatsapp: string | null;
};
export type ClienteEmRisco = LinhaContato & { valor: number; nota: string };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const DIA = 24 * 60 * 60 * 1000;
/** A partir daqui a frase é "ninguém entra"; antes disso o problema é o pouco uso. */
const DIAS_SUMIDO = 7;

function motivoDoRisco(s: SaudeEmpresa): string {
  const dias = s.dias_sem_acesso;
  // O gerador de tipos marca a coluna como não nula, mas quem nunca entrou vem null.
  if (dias === null || dias === undefined) return "Ninguém entrou ainda";
  if (dias >= DIAS_SUMIDO) return `Ninguém entra há ${dias} dias`;
  if (s.usuarios > 1 && s.usuarios_ativos_14d < s.usuarios) {
    const n = s.usuarios_ativos_14d;
    if (n === 0) return "Ninguém usou em 14 dias";
    return `Só ${n} das ${s.usuarios} pessoas ${n === 1 ? "usou" : "usaram"} em 14 dias`;
  }
  if (s.projetos_ativos === 0) return "Nenhum projeto ativo";
  return `Usou em ${s.semanas_ativas} das últimas 4 semanas`;
}

/**
 * Cliente que paga e está em risco: nota de saúde na faixa de risco ou pagamento em
 * atraso. Teste e convidada ficam fora, porque não há receita a perder. Maior valor primeiro.
 */
export function clientesEmRisco(
  receita: Receita,
  saude: SaudeEmpresa[],
  remetente: string,
  agora: Date = new Date()
): ClienteEmRisco[] {
  const valorDe = new Map(receita.mensalidades.map((m) => [m.empresa_id, m.valor]));
  const atrasoDe = new Map(receita.em_atraso.map((a) => [a.empresa_id, a]));

  return saude
    .filter((s) => valorDe.has(s.empresa_id) && (s.faixa === "risco" || atrasoDe.has(s.empresa_id)))
    .map((s) => {
      const atraso = atrasoDe.get(s.empresa_id);
      const contato = { contato: s.contato_nome, remetente };
      let motivo = motivoDoRisco(s);
      let texto =
        s.dias_sem_acesso !== null && s.dias_sem_acesso >= DIAS_SUMIDO
          ? mensagemSemAcesso({ ...contato, dias: s.dias_sem_acesso })
          : mensagemPoucoUso(contato);
      if (atraso) {
        const dias = atraso.desde ? Math.floor((agora.getTime() - new Date(atraso.desde).getTime()) / DIA) : 0;
        motivo = dias > 0 ? `Pagamento atrasado há ${plural(dias, "dia", "dias")}` : "Pagamento atrasado";
        texto = mensagemAtraso({ ...contato, empresa: s.empresa_nome });
      }
      const mudou = tendenciaNota(s.nota, s.nota_7d) !== null;
      return {
        id: s.empresa_id,
        nome: s.empresa_nome,
        motivo,
        whatsapp: linkWhatsApp(s.contato_telefone, texto),
        valor: valorDe.get(s.empresa_id) ?? 0,
        nota: mudou ? `nota ${s.nota}, era ${s.nota_7d}` : `nota ${s.nota}`,
      };
    })
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, "pt-BR"));
}

export function testesTerminando(receita: Receita, remetente: string, agora: Date = new Date()): LinhaContato[] {
  return receita.testes_vencendo.map((t) => ({
    id: t.empresa_id,
    nome: t.empresa_nome,
    motivo: `Termina ${quandoVence(t.vence_em, agora)}. ${
      t.projetos === 0 ? "Ainda sem projeto" : `Já cadastrou ${plural(t.projetos, "projeto", "projetos")}`
    }`,
    whatsapp: linkWhatsApp(
      t.contato_telefone,
      mensagemTesteVencendo({
        contato: t.contato_nome,
        remetente,
        projetos: t.projetos,
        venceEm: t.vence_em,
        agora,
      })
    ),
  }));
}

export type MesReceita = { mes: string; rotulo: string; valor: number | null };

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Os cinco meses fechados e o atual, que é a receita de agora. */
export function receitaPorMes(receita: Receita): MesReceita[] {
  const fechados = receita.historico.map((h) => ({ mes: h.mes, valor: h.mrr }));
  const ultimo = fechados[fechados.length - 1]?.mes;
  const [ano, mes] = ultimo ? ultimo.split("-").map(Number) : [0, 0];
  const atual = mes === 12 ? `${ano + 1}-01` : `${ano}-${String(mes + 1).padStart(2, "0")}`;
  return [...fechados, { mes: atual, valor: receita.mrr }].map((m) => ({
    ...m,
    rotulo: MESES[Number(m.mes.slice(5)) - 1] ?? "",
  }));
}

export type OutroAviso = { id: string; texto: string; to: string };

/** O que pede atenção e não é receita, risco nem venda. */
export function outrosAvisos(p: {
  saude: SaudeEmpresa[];
  custos: CustosIa | undefined;
  atendimentosNovos: number;
  incidentesAbertos: number;
}): OutroAviso[] {
  const itens: OutroAviso[] = [];
  if (p.atendimentosNovos > 0) {
    itens.push({
      id: "atendimentos",
      texto: `${plural(p.atendimentosNovos, "atendimento", "atendimentos")} sem triagem`,
      to: "/ultra-admin/feedback",
    });
  }
  if (p.incidentesAbertos > 0) {
    itens.push({
      id: "incidentes",
      texto: plural(p.incidentesAbertos, "incidente aberto", "incidentes abertos"),
      to: "/ultra-admin/incidentes",
    });
  }
  for (const e of p.custos?.porEmpresa ?? []) {
    if (!e.anomaliaGasto) continue;
    itens.push({
      id: `ia-${e.empresaId}`,
      texto: `${e.empresaNome}: gasto de IA fora do normal hoje`,
      to: "/ultra-admin/custos-ia",
    });
  }
  const vencidas = p.saude.filter((s) => s.situacao_cobranca === "teste_vencido").length;
  if (vencidas > 0) {
    itens.push({
      id: "vencidas",
      texto: `${plural(vencidas, "empresa", "empresas")} só leitura depois do teste`,
      to: "/ultra-admin/testes",
    });
  }
  return itens;
}
