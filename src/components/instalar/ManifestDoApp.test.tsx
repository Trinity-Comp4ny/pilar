import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { Link, MemoryRouter } from "react-router-dom";
import { ManifestDoApp } from "./ManifestDoApp";

beforeEach(() => {
  document.head.innerHTML =
    '<link rel="manifest" href="/manifest.webmanifest" /><meta name="apple-mobile-web-app-title" content="Pilar" /><link rel="apple-touch-icon" href="/apple-touch-icon.png" />';
});
afterEach(() => {
  document.head.innerHTML = "";
});

const manifest = () => document.querySelector('link[rel="manifest"]')?.getAttribute("href");
const appleTouchIcon = () => document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href");
const titulo = () => document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content;

describe("ManifestDoApp", () => {
  it("no portal do cliente, instala o app que abre no portal", () => {
    render(
      <MemoryRouter initialEntries={["/cliente/dashboard"]}>
        <ManifestDoApp />
      </MemoryRouter>
    );
    expect(manifest()).toBe("/manifest-portal.webmanifest");
    expect(titulo()).toBe("Pilar Portal");
    expect(appleTouchIcon()).toBe("/icons/portal-180.png");
  });

  it("no escritório, mantém o manifest do Pilar", () => {
    render(
      <MemoryRouter initialEntries={["/inicio"]}>
        <ManifestDoApp />
      </MemoryRouter>
    );
    expect(manifest()).toBe("/manifest.webmanifest");
    expect(titulo()).toBe("Pilar");
    expect(appleTouchIcon()).toBe("/apple-touch-icon.png");
  });
  it("troca o ícone de instalação ao sair do Campo", () => {
    const tela = render(
      <MemoryRouter initialEntries={["/campo/login"]}>
        <ManifestDoApp />
        <Link to="/inicio">Escritório</Link>
      </MemoryRouter>
    );
    expect(manifest()).toBe("/manifest-campo.webmanifest");
    expect(titulo()).toBe("Pilar Campo");
    expect(appleTouchIcon()).toBe("/icons/campo-180.png");

    fireEvent.click(tela.getByRole("link", { name: "Escritório" }));
    expect(manifest()).toBe("/manifest.webmanifest");
    expect(appleTouchIcon()).toBe("/apple-touch-icon.png");
  });
});
