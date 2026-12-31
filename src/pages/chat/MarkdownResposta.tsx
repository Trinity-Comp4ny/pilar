import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Markdown das respostas do agente (spec 075): negrito, listas, código inline e links
 * internos para os registros citados (SPEC 147).
 * HTML cru nunca é interpretado (react-markdown escapa por padrão), então o
 * conteúdo do modelo não vira vetor de injeção na tela.
 */
export function MarkdownResposta({ children }: { children: string }) {
  return (
    <div className="break-words text-base leading-relaxed md:text-[15px] [&_p]:my-2.5 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_strong]:font-semibold [&_a]:underline [&_a]:underline-offset-2 [&_table]:my-3 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:text-sm [&_th]:border-b [&_th]:border-border [&_th]:py-2 [&_th]:pr-5 [&_th]:text-left [&_th]:font-medium [&_td]:border-b [&_td]:border-border [&_td]:py-2 [&_td]:pr-5 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[13px] [&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:text-[15px] [&_h3]:font-semibold">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        // Imagem carregaria sozinha um endereço escrito pelo modelo: fica de fora.
        disallowedElements={["img"]}
        components={{
          // Link para registro da Pilar (ex.: /projetos/abc) navega sem recarregar o app.
          a: ({ href, children: texto }) =>
            href?.startsWith("/") && !href.startsWith("//") ? (
              <Link to={href}>{texto}</Link>
            ) : (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {texto}
              </a>
            ),
        }}
      >
        {/* "R$ 500" e "12 dias" não se separam na quebra de linha. */}
        {children.replace(/R\$ (?=[\d-])/g, "R$\u00a0").replace(/(\d) (?=dias?\b)/g, "$1\u00a0")}
      </ReactMarkdown>
    </div>
  );
}
