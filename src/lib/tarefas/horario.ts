/** "HH:mm" do banco ("HH:mm:ss") ou do próprio campo. */
export const hhmm = (hora: string | null | undefined): string => (hora ?? "").slice(0, 5);

/** Uma hora depois, sem virar o dia. */
export function umaHoraDepois(hora: string): string {
  const [h, m] = hora.split(":").map(Number);
  return h >= 23 ? "23:59" : `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const horarioInvalido = (inicio: string, fim: string): boolean => !!fim && (!inicio || fim <= inicio);
