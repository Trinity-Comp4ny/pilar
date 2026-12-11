import { useState } from "react";
import { Mail, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RowActions } from "@/components/data/RowActions";
import type { Cliente, ContatoCliente } from "@/hooks/useClientes";
import { formatPhone } from "@/lib/maskUtils";
import { useSalvarContatos } from "@/pages/clientes/hooks/useContatosCliente";
import { Secao } from "./Secao";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const iniciaisDe = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

function Avatar({ nome }: { nome: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-medium text-ink"
    >
      {iniciaisDe(nome)}
    </span>
  );
}

const VAZIO = { nome: "", cargo: "", email: "", telefone: "" };

interface Props {
  cliente: Cliente;
  podeEditar: boolean;
}

/** Quem é a pessoa do outro lado: o contato do cadastro e quantos outros o escritório quiser. */
export function ContatosCliente({ cliente, podeEditar }: Props) {
  const contatos = cliente.contatos ?? [];
  const salvar = useSalvarContatos(cliente.id);
  const [editando, setEditando] = useState<ContatoCliente | "novo" | null>(null);
  const [form, setForm] = useState(VAZIO);

  const nomeDoCliente = `${cliente.nome}${cliente.sobrenome ? ` ${cliente.sobrenome}` : ""}`;
  const temContatoDoCadastro = !!(cliente.email || cliente.contato);

  const abrir = (c: ContatoCliente | "novo") => {
    setForm(
      c === "novo" ? VAZIO : { nome: c.nome, cargo: c.cargo ?? "", email: c.email ?? "", telefone: c.telefone ?? "" }
    );
    setEditando(c);
  };

  const emailInvalido = form.email.trim() !== "" && !EMAIL_RE.test(form.email.trim());
  const podeSalvar = form.nome.trim() !== "" && !emailInvalido;

  const gravar = async (lista: ContatoCliente[]) => {
    await salvar.mutateAsync(lista);
  };

  const confirmar = async () => {
    if (!editando || !podeSalvar) return;
    const item: ContatoCliente = {
      id: editando === "novo" ? crypto.randomUUID() : editando.id,
      nome: form.nome.trim(),
      cargo: form.cargo.trim() || undefined,
      email: form.email.trim() || undefined,
      telefone: form.telefone.trim() || undefined,
    };
    const proxima = editando === "novo" ? [...contatos, item] : contatos.map((c) => (c.id === item.id ? item : c));
    await gravar(proxima);
    setEditando(null);
  };

  return (
    <>
      <Secao
        titulo="Contatos"
        acao={
          podeEditar && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full"
              aria-label="Adicionar contato"
              onClick={() => abrir("novo")}
            >
              <Plus className="h-4 w-4" />
            </Button>
          )
        }
      >
        <ul className="space-y-3">
          {temContatoDoCadastro && (
            <li className="flex items-center gap-3">
              <Avatar nome={nomeDoCliente} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{nomeDoCliente}</p>
                <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                  {cliente.email && (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <Mail className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate">{cliente.email}</span>
                    </span>
                  )}
                  {cliente.contato && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3 w-3 shrink-0" aria-hidden />
                      {formatPhone(cliente.contato)}
                    </span>
                  )}
                </p>
              </div>
            </li>
          )}
          {contatos.map((c) => (
            <li key={c.id} className="flex items-center gap-3">
              <Avatar nome={c.nome} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{c.nome}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[c.cargo, c.telefone ? formatPhone(c.telefone) : null, c.email].filter(Boolean).join(" · ")}
                </p>
              </div>
              {podeEditar && (
                <RowActions
                  label={c.nome}
                  actions={[
                    { label: "Editar", icon: Pencil, onClick: () => abrir(c) },
                    {
                      label: "Remover",
                      icon: Trash2,
                      destructive: true,
                      onClick: () => void gravar(contatos.filter((x) => x.id !== c.id)),
                    },
                  ]}
                />
              )}
            </li>
          ))}
          {!temContatoDoCadastro && contatos.length === 0 && (
            <li className="text-sm text-muted-foreground">Nenhum contato ainda.</li>
          )}
        </ul>
      </Secao>

      <FormDialog
        open={editando !== null}
        onOpenChange={(aberto) => !aberto && setEditando(null)}
        title={editando === "novo" ? "Novo contato" : "Editar contato"}
        onSubmit={() => void confirmar()}
        submitLabel="Salvar"
        isPending={salvar.isPending}
        submitDisabled={!podeSalvar}
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="contato-nome">Nome</Label>
            <Input id="contato-nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contato-cargo">Cargo</Label>
            <Input
              id="contato-cargo"
              placeholder="Ex: Diretor de obras"
              value={form.cargo}
              onChange={(e) => setForm({ ...form, cargo: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="contato-email">E-mail</Label>
              <Input
                id="contato-email"
                type="email"
                value={form.email}
                aria-invalid={emailInvalido}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              {emailInvalido && <p className="text-xs text-danger-mid">E-mail inválido.</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="contato-telefone">Celular</Label>
              <Input
                id="contato-telefone"
                type="tel"
                placeholder="(00) 00000-0000"
                value={form.telefone}
                onChange={(e) => setForm({ ...form, telefone: e.target.value })}
              />
            </div>
          </div>
        </div>
      </FormDialog>
    </>
  );
}
