import { linkAuth } from "@/components/auth/campos";
import type { ProdutoConvidado } from "@/components/auth/produtos";
import { urlDoLoginExterno } from "@/lib/entradasExternas";

interface AtalhoProdutoProps {
  produto: ProdutoConvidado;
  pergunta: string;
  acao: string;
}

/** Linha no login do escritório que leva ao Portal do Cliente ou ao Pilar Campo (outro subdomínio). */
export function AtalhoProduto({ produto, pergunta, acao }: AtalhoProdutoProps) {
  return (
    <p>
      {pergunta}{" "}
      <a href={urlDoLoginExterno(produto, window.location.hostname)} className={linkAuth}>
        {acao}
      </a>
    </p>
  );
}
