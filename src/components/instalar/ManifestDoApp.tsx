import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { entradaExternaPorHost } from "@/lib/entradasExternas";
import { MANIFEST_POR_PUBLICO, publicoDaRota } from "@/lib/instalarApp";

/** Seleciona os recursos de instalação pelo subdomínio ou pela rota atual. */
export function ManifestDoApp() {
  const { pathname } = useLocation();
  const publico = entradaExternaPorHost(window.location.hostname) ?? publicoDaRota(pathname);

  useEffect(() => {
    const { href, titulo, appleTouchIcon } = MANIFEST_POR_PUBLICO[publico];
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (link && link.getAttribute("href") !== href) link.setAttribute("href", href);
    const touchIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (touchIcon && touchIcon.getAttribute("href") !== appleTouchIcon) {
      touchIcon.setAttribute("href", appleTouchIcon);
    }
    const meta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (meta && meta.content !== titulo) meta.content = titulo;
  }, [publico]);

  return null;
}
