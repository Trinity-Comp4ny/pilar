/**
 * Utilitários para tratamento de datas
 * Resolve problemas com conversão de datas e timestamp 0 (31/12/1969)
 */

/**
 * Verifica se uma data é inválida (31/12/1969 ou similar)
 */
export const isInvalidDate = (dateString: string | null | undefined): boolean => {
  if (!dateString) return true;

  const date = new Date(dateString);
  // Verifica se o ano é 1969 (timestamp 0) ou se a data é inválida
  return date.getFullYear() === 1969 || isNaN(date.getTime());
};

/**
 * Retorna a data correta para exibição baseada no status
 * - Se status = "Recebido": usa data_recebimento (data real do pagamento)
 * - Se status = "Pendente": usa data_vencimento (data planejada)
 * - Fallbacks inteligentes para diferentes cenários
 */
export const getDisplayDate = (
  dataRecebimento: string | null | undefined,
  dataVencimento: string | null | undefined,
  status?: string | null
): string | null => {
  // Se for recebido, prioriza data_recebimento (data real do pagamento)
  if (status === "Recebido" || status === "Recebida") {
    if (dataRecebimento && !isInvalidDate(dataRecebimento)) {
      return dataRecebimento;
    }
    // Se não tiver data_recebimento mas for recebido, usa data_vencimento
    if (dataVencimento && !isInvalidDate(dataVencimento)) {
      return dataVencimento;
    }
  }

  // Se for pendente, usa data_vencimento (data planejada)
  if (status === "Pendente") {
    if (dataVencimento && !isInvalidDate(dataVencimento)) {
      return dataVencimento;
    }
    // Se não tiver data_vencimento mas for pendente (automação), usa data_recebimento
    if (dataRecebimento && !isInvalidDate(dataRecebimento)) {
      return dataRecebimento;
    }
  }

  // Se não tiver status, usa a lógica original (prioriza data_recebimento)
  if (dataRecebimento && !isInvalidDate(dataRecebimento)) {
    return dataRecebimento;
  }

  if (dataVencimento && !isInvalidDate(dataVencimento)) {
    return dataVencimento;
  }

  return null;
};

/**
 * Formata data corrigindo problema de timezone (adiciona T00:00:00)
 */
export const formatDate = (dateString: string | null | undefined): string => {
  if (!dateString) return "-";
  // Data pura ganha hora local (sem ela, o dia recua no fuso do Brasil); timestamp já traz a sua.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(dateString) ? `${dateString}T00:00:00` : dateString);
  return isNaN(date.getTime()) ? "-" : date.toLocaleDateString("pt-BR");
};

/**
 * Formata data curta (dd/MM). String é data pura (corrige o timezone); Date é usado como está.
 */
export const formatDateShort = (value: string | Date | null | undefined): string => {
  if (!value) return "-";
  const date = typeof value === "string" ? new Date(value + "T00:00:00") : value;
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};

/** "5 de março" */
export const formatDiaMesLongo = (date: Date): string =>
  date.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });

/** "05 de mar." */
export const formatDiaMesCurto = (date: Date): string =>
  date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

/** "5 de mar. de 2026" */
export const formatDiaMesAnoCurto = (date: Date): string =>
  date.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });

/** "05 de março de 2026" */
export const formatDataPorExtenso = (date: Date): string =>
  date.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

/**
 * Formata data para exibição no formato dd/MM/yyyy
 */
export const formatDateDisplay = (dateString: string | null | undefined): string => {
  const validDate = getDisplayDate(dateString, dateString);
  if (!validDate) return "-";

  try {
    // Parse the date string to avoid timezone conversion issues
    // If it's in YYYY-MM-DD format, split and create date in local timezone
    if (validDate.includes("-")) {
      const parts = validDate.split(" ")[0].split("-"); // Take only the date part
      const year = parseInt(parts[0]);
      const month = parseInt(parts[1]) - 1; // JavaScript months are 0-indexed
      const day = parseInt(parts[2]);

      const date = new Date(year, month, day);
      return date.toLocaleDateString("pt-BR");
    }

    // Fallback for other formats
    const date = new Date(validDate);
    return date.toLocaleDateString("pt-BR");
  } catch {
    return "-";
  }
};
