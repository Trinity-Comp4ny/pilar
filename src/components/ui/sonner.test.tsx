import { expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { Toaster, toast } from "./sonner";

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ analytics: { track } }));

it("mede cada aviso de erro uma vez, e só os de erro", async () => {
  render(<Toaster />);
  toast.success("Cliente salvo");
  toast.error("Não foi possível salvar", { description: "detalhe técnico" });
  await waitFor(() => expect(track).toHaveBeenCalled());
  toast.success("Outro aviso");
  await waitFor(() => expect(document.body).toHaveTextContent("Outro aviso"));
  expect(track).toHaveBeenCalledExactlyOnceWith("aviso_erro_exibido", { rotulo: "Não foi possível salvar" });
});
