/**
 * Ponte entre o chat dos agentes e os formulários do app (ADR 0055: `pages/chat` não importa de
 * outra página). O chat abre o MESMO formulário da tela, já preenchido: campo criado, renomeado ou
 * tirado no app muda aqui sozinho, e o que o agente preenche é conferido pelos tipos do formulário.
 */
import { lazy, Suspense, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AnexoPendente } from "@/lib/anexosLancamento";
import type { ClienteInicial } from "@/pages/clientes/ClienteFormDialog";
import type { FormState as FornecedorForm } from "@/pages/fornecedores/formulario";
import type { LeadFormData } from "@/pages/leads/components/LeadFormDialog";
import type { PessoaFormData } from "@/schemas/pessoaSchema";
import type { FormData as LancamentoForm } from "@/pages/financeiro/lib/lancamentoFormSchema";
import type { CartaoInicial, ContaInicial } from "@/pages/financeiro/hooks/useCarteiraForm";
import type { ProjetoInicial } from "@/pages/projetos/components/useProjetoForm";

export { useFinanceAuxData } from "@/pages/financeiro/hooks/useFinanceAuxData";
export {
  schema as lancamentoSchema,
  defaultValues as lancamentoPadrao,
} from "@/pages/financeiro/lib/lancamentoFormSchema";

export type AditivoInicial = { projetoId?: string; descricao?: string; motivo?: string; valor?: number };

/** O que cada formulário do app aceita receber preenchido. */
export type InicialPorEntidade = {
  cliente: ClienteInicial;
  fornecedor: Partial<FornecedorForm>;
  pessoa: Partial<PessoaFormData>;
  lead: Partial<LeadFormData>;
  conta: ContaInicial;
  cartao: CartaoInicial;
  receita: Partial<LancamentoForm>;
  despesa: Partial<LancamentoForm>;
  projeto: ProjetoInicial;
  aditivo: AditivoInicial;
};
export type EntidadeComFormulario = keyof InicialPorEntidade;
export type Preenchido = {
  [E in EntidadeComFormulario]: { entidade: E; inicial: InicialPorEntidade[E] };
}[EntidadeComFormulario];

const carregar = {
  cliente: () => import("@/pages/clientes/ClienteFormDialog"),
  fornecedor: () => import("./FormularioFornecedor"),
  pessoa: () => import("./FormularioPessoa"),
  lead: () => import("@/pages/leads/components/NovoLeadDialog"),
  carteira: () => import("./FormularioCarteira"),
  lancamento: () => import("@/pages/financeiro/components/LancamentoFormDialog"),
  projeto: () => import("./FormularioProjeto"),
  aditivo: () => import("./FormularioAditivo"),
};

const Cliente = lazy(() => carregar.cliente().then((m) => ({ default: m.ClienteFormDialog })));
const Fornecedor = lazy(() => carregar.fornecedor().then((m) => ({ default: m.FormularioFornecedor })));
const Pessoa = lazy(() => carregar.pessoa().then((m) => ({ default: m.FormularioPessoa })));
const Lead = lazy(() => carregar.lead().then((m) => ({ default: m.NovoLeadDialog })));
const Conta = lazy(() => carregar.carteira().then((m) => ({ default: m.FormularioConta })));
const Cartao = lazy(() => carregar.carteira().then((m) => ({ default: m.FormularioCartao })));
const Lancamento = lazy(() => carregar.lancamento().then((m) => ({ default: m.LancamentoFormDialog })));
const Projeto = lazy(() => carregar.projeto().then((m) => ({ default: m.FormularioProjeto })));
const Aditivo = lazy(() => carregar.aditivo().then((m) => ({ default: m.FormularioAditivo })));

/** Baixa o formulário antes do toque, para ele abrir na hora. Falhou: o toque tenta de novo. */
export function prepararFormulario(entidade: EntidadeComFormulario) {
  const chave =
    entidade === "receita" || entidade === "despesa"
      ? "lancamento"
      : entidade === "conta" || entidade === "cartao"
        ? "carteira"
        : entidade;
  carregar[chave]().catch(() => undefined);
}

type Props = {
  preenchido: Preenchido;
  /** Só lançamento: o arquivo que deu origem entra como anexo. */
  anexos?: AnexoPendente[];
  onFechar: () => void;
  /** `grupo`: lançamento parcelado, para desfazer todas as parcelas. */
  onCriado: (id: string, grupo?: string) => void;
};

export function FormularioDoApp({ preenchido, anexos, onFechar, onCriado }: Props) {
  // Congelado na abertura: referência nova a cada render apagaria o que a pessoa está digitando.
  const [p] = useState(preenchido);
  const [anexosIniciais] = useState(anexos);
  const queryClient = useQueryClient();

  const aoMudar = (aberto: boolean) => {
    if (!aberto) onFechar();
  };
  const criado = (id?: string, grupo?: string | null) => {
    // A tela do módulo tem a própria lista em cache: sem isto o registro novo não aparece lá.
    void queryClient.invalidateQueries();
    if (id) onCriado(id, grupo ?? undefined);
  };
  const base = { open: true, onOpenChange: aoMudar };

  const formulario = () => {
    switch (p.entidade) {
      case "cliente":
        return <Cliente {...base} cliente={null} inicial={p.inicial} onSaved={criado} />;
      case "fornecedor":
        return <Fornecedor {...base} inicial={p.inicial} onCriado={criado} />;
      case "pessoa":
        return <Pessoa {...base} inicial={p.inicial} onCriado={criado} />;
      case "lead":
        return <Lead {...base} inicial={p.inicial} onCriado={criado} />;
      case "conta":
        return <Conta inicial={p.inicial} onFechar={onFechar} onCriado={criado} />;
      case "cartao":
        return <Cartao inicial={p.inicial} onFechar={onFechar} onCriado={criado} />;
      case "receita":
      case "despesa":
        return (
          <Lancamento
            {...base}
            tipo={p.entidade}
            inicial={p.inicial}
            anexosIniciais={anexosIniciais}
            onSaved={(c) => criado(c?.id, c?.grupoParcela)}
          />
        );
      case "projeto":
        return <Projeto {...base} inicial={p.inicial} onCriado={criado} />;
      case "aditivo":
        return <Aditivo inicial={p.inicial} onFechar={onFechar} onCriado={criado} />;
    }
  };

  return <Suspense fallback={null}>{formulario()}</Suspense>;
}
