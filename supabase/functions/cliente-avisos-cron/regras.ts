/** Regras do cliente-avisos-cron sem banco nem rede. O index.ts busca, envia e grava. */

export type Conferencia = {
  informe_id: string;
  status: "confirmado" | "recusado";
  motivo: string | null;
  empresa_id: string;
  empresa_nome: string;
  empresa_email: string;
  cliente_nome: string;
  cliente_email: string;
  projeto_id: string;
  projeto_nome: string;
  descricao: string;
  valor: number;
  /** Saldo da parcela quando o escritório recebeu só uma parte. */
  falta: number | null;
  pago_em: string;
};

export type Lembrete = {
  cobranca_id: string;
  receita_id: string;
  empresa_id: string;
  empresa_nome: string;
  empresa_email: string;
  pix_chave: string | null;
  pix_instrucoes: string | null;
  cliente_nome: string;
  cliente_email: string;
  assunto: string;
  abertura: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  projeto_portal_id: string | null;
};

export type ResultadoEnvio = { ok: true } | { ok: false; skipped: "suprimido" | "dry_run" | "duplicado" };
export type Resumo = { enviados: number; falhas: number };

type Deps<T> = {
  enviar: (item: T) => Promise<ResultadoEnvio>;
  marcar: (item: T) => Promise<void>;
  aoFalhar: (item: T, erro: unknown) => void;
};

/**
 * Um informe pode ter mais de um acesso no portal. Só é marcado quando nenhum envio dele falhou:
 * na próxima rodada a chave de idempotência não repete quem já recebeu.
 */
export async function avisarConferencias(linhas: Conferencia[], deps: Deps<Conferencia>): Promise<Resumo> {
  const porInforme = new Map<string, Conferencia[]>();
  for (const l of linhas) porInforme.set(l.informe_id, [...(porInforme.get(l.informe_id) ?? []), l]);

  const resumo: Resumo = { enviados: 0, falhas: 0 };
  for (const acessos of porInforme.values()) {
    let falhou = false;
    for (const acesso of acessos) {
      try {
        if ((await deps.enviar(acesso)).ok) resumo.enviados += 1;
      } catch (erro) {
        falhou = true;
        resumo.falhas += 1;
        deps.aoFalhar(acesso, erro);
      }
    }
    if (falhou) continue;
    try {
      await deps.marcar(acessos[0]);
    } catch (erro) {
      resumo.falhas += 1;
      deps.aoFalhar(acessos[0], erro);
    }
  }
  return resumo;
}

/**
 * Endereço bloqueado ou envio desligado não vira "enviada": o rascunho segue na fila do escritório,
 * que não pode achar que o cliente foi lembrado. "duplicado" já saiu, então conta como enviada.
 */
export async function enviarLembretes(linhas: Lembrete[], deps: Deps<Lembrete>): Promise<Resumo> {
  const resumo: Resumo = { enviados: 0, falhas: 0 };
  for (const lembrete of linhas) {
    try {
      const envio = await deps.enviar(lembrete);
      if (!envio.ok && envio.skipped !== "duplicado") continue;
      await deps.marcar(lembrete);
      resumo.enviados += 1;
    } catch (erro) {
      resumo.falhas += 1;
      deps.aoFalhar(lembrete, erro);
    }
  }
  return resumo;
}
