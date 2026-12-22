import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({ drive: {} as object, agenda: {} as object, autodesk: {} as object }));
vi.mock("@/hooks/useGoogleDrive", () => ({ useStatusDrive: () => h.drive }));
vi.mock("@/hooks/useGoogleAgenda", () => ({ useStatusAgenda: () => h.agenda }));
vi.mock("./Autodesk", () => ({ useEstadoAutodesk: () => h.autodesk }));

import { ResumoFontes } from "./ResumoFontes";

const ok = (data: object) => ({ isLoading: false, isError: false, data });
const linhas = () => {
  render(<ResumoFontes />);
  return screen.getAllByRole("listitem").map((l) => l.textContent);
};

describe("ResumoFontes", () => {
  beforeEach(() => {
    h.drive = ok({ conectado: true });
    h.agenda = ok({ conectado: true, reconectar: true });
    h.autodesk = ok({ configurado: false, conectado: false });
  });

  it("mostra o estado real de cada fonte e a ressalva de escrita", () => {
    const [drive, agenda, autodesk, extrato] = linhas();
    expect(drive).toMatch(/Conectado$/);
    expect(agenda).toMatch(/Conecte de novo$/);
    expect(autodesk).toMatch(/Ainda não disponível$/);
    expect(extrato).toMatch(/Envio manual$/);
    expect(screen.getByText(/não autoriza a Pilar a escrever/)).toBeInTheDocument();
  });

  it("não chama de conectada a fonte que ainda não respondeu ou falhou", () => {
    h.drive = { isLoading: true, isError: false };
    h.agenda = { isLoading: false, isError: true };
    h.autodesk = ok({ configurado: true, conectado: false });
    const [drive, agenda, autodesk] = linhas();
    expect(drive).toMatch(/Verificando$/);
    expect(agenda).toMatch(/Sem resposta agora$/);
    expect(autodesk).toMatch(/Não conectado$/);
  });

  it("tudo ligado ou nada ligado", () => {
    h.drive = ok({ conectado: false });
    h.agenda = ok({ conectado: false });
    h.autodesk = ok({ configurado: true, conectado: true });
    const [drive, agenda, autodesk] = linhas();
    expect(drive).toMatch(/Não conectado$/);
    expect(agenda).toMatch(/Não conectado$/);
    expect(autodesk).toMatch(/Conectado$/);
  });
});
