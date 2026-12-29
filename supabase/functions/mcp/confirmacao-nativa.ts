// O "sim" pedido pelo próprio aplicativo (elicitation, MCP 2026-07-28). O modelo não preenche a
// resposta: ela volta num campo do protocolo que ele não escreve. Quem não declara elicitation
// segue pelo caminho antigo (confirma vindo do modelo).

export const CHAVE_DA_PERGUNTA = "confirmacao";
const VALIDADE_MS = 15 * 60 * 1000;

export interface ProtocoloModerno {
  /** O cliente declarou que sabe perguntar ao usuário por formulário. */
  perguntaAoUsuario: boolean;
  inputResponses?: unknown;
  requestState?: unknown;
}

/** Amarra a resposta a quem perguntou e ao que foi perguntado. */
export interface Vinculo {
  usuarioId: string;
  clientId: string;
  sessionId: string;
  solicitacaoId: string;
  tipo: string;
}

const textoDe = (v: Vinculo, expira: number) =>
  [v.usuarioId, v.clientId, v.sessionId, v.solicitacaoId, v.tipo, expira].join("|");

async function assinar(segredo: string, texto: string): Promise<string> {
  const bytes = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    bytes.encode(`mcp-confirmacao:${segredo}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", chave, bytes.encode(texto));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function selar(segredo: string, vinculo: Vinculo, agora = Date.now()): Promise<string> {
  const expira = agora + VALIDADE_MS;
  return `${expira}.${await assinar(segredo, textoDe(vinculo, expira))}`;
}

export async function seloValido(segredo: string, vinculo: Vinculo, selo: unknown, agora = Date.now()) {
  if (typeof selo !== "string") return false;
  const [prazo, mac] = selo.split(".");
  const expira = Number(prazo);
  if (!mac || !Number.isSafeInteger(expira) || expira < agora) return false;
  const esperado = await assinar(segredo, textoDe(vinculo, expira));
  if (esperado.length !== mac.length) return false;
  let diferenca = 0;
  for (let i = 0; i < mac.length; i++) diferenca |= esperado.charCodeAt(i) ^ mac.charCodeAt(i);
  return diferenca === 0;
}

/** accept, decline ou cancel; null quando o cliente ainda não respondeu. */
export function respostaDoUsuario(inputResponses: unknown): string | null {
  if (!inputResponses || typeof inputResponses !== "object") return null;
  const resposta = (inputResponses as Record<string, unknown>)[CHAVE_DA_PERGUNTA];
  if (!resposta || typeof resposta !== "object") return null;
  const acao = (resposta as Record<string, unknown>).action;
  return typeof acao === "string" ? acao : null;
}

export function pedirSim(mensagem: string, requestState: string) {
  return {
    resultType: "input_required" as const,
    inputRequests: {
      [CHAVE_DA_PERGUNTA]: {
        method: "elicitation/create",
        params: { mode: "form", message: mensagem, requestedSchema: { type: "object", properties: {} } },
      },
    },
    requestState,
  };
}

// "nome_do_campo" vira "Nome do campo"; referências mostram o nome, não o UUID.
function descreverCadastro(resultado: Record<string, unknown>): string {
  const antes = (resultado.antes ?? null) as Record<string, unknown> | null;
  const depois = (resultado.depois ?? {}) as Record<string, unknown>;
  const nomes = (resultado.nomes ?? {}) as Record<string, unknown>;
  const linhas = Object.entries(depois).map(([campo, valor]) => {
    const rotulo = campo.replace(/_id$/, "").replaceAll("_", " ");
    const novo = nomes[campo] ?? valor ?? "vazio";
    const prefixo = `• ${rotulo.charAt(0).toUpperCase()}${rotulo.slice(1)}: `;
    return antes ? `${prefixo}${antes[campo] ?? "vazio"} → ${novo}` : `${prefixo}${novo}`;
  });
  const [assunto, verbo] = String(resultado.acao).split("_");
  const titulo = `${verbo === "editar" ? "Alterar" : "Registrar"} ${assunto} "${resultado.titulo ?? ""}"`;
  return `Confirmar na Pilar?\n${titulo}\n${linhas.join("\n")}`.slice(0, 3900);
}

const CAMPOS_LEAD = [
  ["empresa_lead", "Empresa"],
  ["email", "E-mail"],
  ["contato", "Telefone"],
  ["origem", "Origem"],
  ["etapa", "Etapa"],
] as const;

function descreverLead(resultado: Record<string, unknown>): string {
  const antes = (resultado.antes ?? {}) as Record<string, unknown>;
  const depois = (resultado.depois ?? {}) as Record<string, unknown>;
  const criar = resultado.acao === "criar";
  const linhas = criar
    ? CAMPOS_LEAD.filter(([campo]) => campo in depois).map(([campo, rotulo]) => `• ${rotulo}: ${depois[campo]}`)
    : [`• Etapa: ${antes.etapa ?? "nenhuma"} → ${depois.etapa}`];
  const titulo = `${criar ? "Novo lead" : "Lead"} "${resultado.lead}"`;
  return `Confirmar na Pilar?\n${titulo}\n${linhas.join("\n")}`.slice(0, 3900);
}

const CAMPOS = [
  ["titulo", "Título"],
  ["prazo", "Prazo"],
  ["responsavel", "Responsável"],
] as const;

function descreverEdicao(resultado: Record<string, unknown>): string {
  const antes = (resultado.antes ?? {}) as Record<string, unknown>;
  const depois = resultado.depois as Record<string, unknown>;
  const valor = (campo: string, v: unknown) =>
    v === null || v === undefined ? "nenhum" : campo === "prazo" ? String(v).split("-").reverse().join("/") : String(v);
  const criar = resultado.acao === "criar";
  const linhas = CAMPOS.filter(([campo]) => campo in depois).map(([campo, rotulo]) =>
    criar
      ? `• ${rotulo}: ${valor(campo, depois[campo])}`
      : `• ${rotulo}: ${valor(campo, antes[campo])} → ${valor(campo, depois[campo])}`
  );
  const onde = criar ? `Nova tarefa em ${resultado.projeto}` : `Tarefa "${antes.titulo}"`;
  return `Confirmar na Pilar?\n${onde}\n${linhas.join("\n")}`.slice(0, 3900);
}

/** Texto que o usuário lê antes de tocar em confirmar. Vem do banco, nunca dos argumentos. */
export function descreverMudanca(resultado: Record<string, unknown>, nomeDoProjeto: string | null): string {
  const destino = String(resultado.status_destino ?? "");
  const rotulo: Record<string, string> = { a_fazer: "A fazer", fazendo: "Fazendo", concluida: "Concluída" };
  const nome = (status: unknown) => rotulo[String(status)] ?? String(status);
  if (resultado.dominio !== undefined) return descreverCadastro(resultado);
  if (resultado.lead !== undefined) return descreverLead(resultado);
  if (resultado.depois) return descreverEdicao(resultado);
  if (Array.isArray(resultado.itens)) {
    const linhas = (resultado.itens as Record<string, unknown>[]).map(
      (i) => `• ${String(i.titulo)}: ${nome(i.status_anterior)} → ${nome(destino)}`
    );
    return `Confirmar na Pilar?\n${linhas.join("\n")}`.slice(0, 3900);
  }
  return `Confirmar na Pilar?\n• ${nomeDoProjeto ?? "Projeto"}: ${nome(resultado.status_anterior)} → ${nome(destino)}`;
}
