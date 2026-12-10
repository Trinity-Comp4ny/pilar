import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { MANIFEST_POR_PUBLICO, publicoDaRota } from "@/lib/instalarApp";

/** Mantém o manifest e o título de instalação na experiência da rota atual. */
export function ManifestDoApp() {
  const { pathname } = useLocation();
  const publico = publicoDaRota(pathname);

  useEffect(() => {
    const { href, titulo } = MANIFEST_POR_PUBLICO[publico];
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (link && link.getAttribute("href") !== href) link.setAttribute("href", href);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (meta && meta.content !== titulo) meta.content = titulo;
  }, [publico]);

  return null;
}
