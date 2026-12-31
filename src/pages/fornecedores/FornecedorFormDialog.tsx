import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { MultiSelectFilter } from "@/components/filters/MultiSelectFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { isValidCNPJ } from "@/lib/brasilApi";
import { formatCNPJ, formatPhone, onlyDigits, validateEmail } from "@/lib/maskUtils";
import { getRawErrorMessage, getSafeErrorMessage } from "@/lib/safeError";
import type { LinhaFornecedor } from "./exportarFornecedores";
import { chaveCategoria, EMPTY_FORM, juntarCategorias, type FormState } from "./formulario";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sem fornecedor, o formulário cadastra um novo. */
  fornecedor: (LinhaFornecedor & { id: string }) | null;
  categoriasConhecidas: string[];
  /** Cadastro novo que já nasce preenchido (vem do chat dos agentes). */
  inicial?: Partial<FormState>;
  onSalvo: (id?: string) => void;
}

/** Cadastro e edição. Quem abre troca a `key` a cada abertura: o formulário nasce preenchido e limpo de erro. */
export function FornecedorFormDialog({
  open,
  onOpenChange,
  fornecedor,
  categoriasConhecidas,
  inicial,
  onSalvo,
}: Props) {
  const [form, setForm] = useState<FormState>(() =>
    fornecedor
      ? {
          nome: fornecedor.nome,
          cnpj: fornecedor.cnpj ? formatCNPJ(fornecedor.cnpj) : "",
          contato: fornecedor.contato ?? "",
          email: fornecedor.email ?? "",
          telefone: fornecedor.telefone ? formatPhone(fornecedor.telefone) : "",
          categorias: fornecedor.categorias,
        }
      : {
          ...EMPTY_FORM,
          ...inicial,
          cnpj: formatCNPJ(inicial?.cnpj ?? ""),
          telefone: formatPhone(inicial?.telefone ?? ""),
        }
  );
  const [novaCategoria, setNovaCategoria] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [cnpjError, setCnpjError] = useState("");
  const [emailError, setEmailError] = useState("");

  const categorias = useMemo(
    () => juntarCategorias([...categoriasConhecidas, ...form.categorias]),
    [categoriasConhecidas, form.categorias]
  );
  const opcoesCategoria = categorias.map((categoria) => ({ value: categoria, label: categoria }));

  const handleCnpjChange = (value: string) => {
    const formatted = formatCNPJ(value);
    setForm((prev) => ({ ...prev, cnpj: formatted }));
    if (cnpjError) setCnpjError("");
  };

  const handleTelefoneChange = (value: string) => {
    const formatted = formatPhone(value);
    setForm((prev) => ({ ...prev, telefone: formatted }));
  };

  const validateForm = (): boolean => {
    if (!form.nome.trim()) {
      toast.error("O nome do fornecedor é obrigatório");
      return false;
    }
    let valid = true;
    const cnpjDigits = onlyDigits(form.cnpj);
    if (cnpjDigits.length > 0 && !isValidCNPJ(form.cnpj)) {
      setCnpjError("CNPJ inválido");
      valid = false;
    } else {
      setCnpjError("");
    }
    if (form.email.trim() && !validateEmail(form.email.trim())) {
      setEmailError("E-mail inválido");
      valid = false;
    } else {
      setEmailError("");
    }
    return valid;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setIsSaving(true);
    let id = fornecedor?.id;
    try {
      const cnpjRaw = onlyDigits(form.cnpj) || null;
      const telefoneRaw = onlyDigits(form.telefone) || null;

      if (fornecedor) {
        const { error } = await supabase
          .from("fornecedores")
          .update({
            nome: form.nome.trim(),
            cnpj: cnpjRaw,
            contato: form.contato.trim() || null,
            email: form.email.trim() || null,
            telefone: telefoneRaw,
            categorias: form.categorias,
          })
          .eq("id", fornecedor.id);
        if (error) throw error;
        toast.success("Fornecedor atualizado");
      } else {
        const { data: criado, error } = await supabase
          .from("fornecedores")
          .insert({
            nome: form.nome.trim(),
            cnpj: cnpjRaw,
            contato: form.contato.trim() || null,
            email: form.email.trim() || null,
            telefone: telefoneRaw,
            categorias: form.categorias,
            empresa_id: (await supabase.rpc("get_user_empresa_id")).data,
          } as never)
          .select("id")
          .single();
        if (error) throw error;
        id = criado?.id;
        toast.success("Fornecedor adicionado");
      }
      onOpenChange(false);
      onSalvo(id);
    } catch (err) {
      // PostgrestError é objeto plano (não `instanceof Error`): ler a mensagem por getRawErrorMessage,
      // senão o CNPJ duplicado (fornecedores_unique_empresa_cnpj) caía no aviso genérico.
      const message = getRawErrorMessage(err);
      if (message.includes("unique") || message.includes("duplicate") || message.includes("fornecedores_cnpj")) {
        toast.error("CNPJ já cadastrado para outro fornecedor");
      } else {
        toast.error("Não foi possível salvar o fornecedor", {
          description: getSafeErrorMessage(err, "Confira os dados e tente de novo."),
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  function adicionarCategoria() {
    const nome = novaCategoria.trim().replace(/\s+/g, " ");
    if (!nome) return;
    const categoria = categorias.find((item) => chaveCategoria(item) === chaveCategoria(nome)) ?? nome;
    setForm((prev) =>
      prev.categorias.includes(categoria) ? prev : { ...prev, categorias: [...prev.categorias, categoria] }
    );
    setNovaCategoria("");
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={fornecedor ? "Editar fornecedor" : "Novo fornecedor"}
      description={fornecedor ? "Atualize os dados do fornecedor" : "Cadastre um novo fornecedor"}
      onSubmit={() => void handleSave()}
      isPending={isSaving}
      submitLabel={fornecedor ? "Atualizar" : "Salvar"}
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="nome">Nome / Razão Social *</Label>
          <Input
            id="nome"
            value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
            placeholder="Razão social ou nome fantasia"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cnpj">CNPJ</Label>
          <Input
            id="cnpj"
            value={form.cnpj}
            onChange={(e) => handleCnpjChange(e.target.value)}
            placeholder="00.000.000/0000-00"
            aria-invalid={!!cnpjError}
            aria-describedby={cnpjError ? "fornecedor-cnpj-error" : undefined}
            className={cnpjError ? "border-danger-mid focus-visible:ring-danger-mid" : ""}
          />
          {cnpjError && (
            <p id="fornecedor-cnpj-error" role="alert" className="text-xs text-danger-mid">
              {cnpjError}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="contato">Contato</Label>
            <Input
              id="contato"
              value={form.contato}
              onChange={(e) => setForm({ ...form, contato: e.target.value })}
              placeholder="Nome do contato"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="telefone">Telefone</Label>
            <Input
              id="telefone"
              value={form.telefone}
              onChange={(e) => handleTelefoneChange(e.target.value)}
              placeholder="(00) 00000-0000"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => {
              setForm({ ...form, email: e.target.value });
              if (emailError) setEmailError("");
            }}
            placeholder="email@exemplo.com"
            aria-invalid={!!emailError}
            aria-describedby={emailError ? "fornecedor-email-error" : undefined}
            className={emailError ? "border-danger-mid focus-visible:ring-danger-mid" : ""}
          />
          {emailError && (
            <p id="fornecedor-email-error" role="alert" className="text-xs text-danger-mid">
              {emailError}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <MultiSelectFilter
            label="Categorias"
            options={opcoesCategoria}
            selected={form.categorias}
            onChange={(categorias) => setForm((prev) => ({ ...prev, categorias }))}
          />
          {!!form.categorias.length && (
            <div className="flex flex-wrap gap-1">
              {form.categorias.map((categoria) => (
                <Badge key={categoria} variant="secondary">
                  {categoria}
                </Badge>
              ))}
            </div>
          )}
          <Label htmlFor="fornecedor-nova-categoria">Nova categoria</Label>
          <div className="flex gap-2">
            <Input
              id="fornecedor-nova-categoria"
              maxLength={80}
              value={novaCategoria}
              onChange={(e) => setNovaCategoria(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  adicionarCategoria();
                }
              }}
            />
            <Button type="button" variant="outline" disabled={!novaCategoria.trim()} onClick={adicionarCategoria}>
              Adicionar
            </Button>
          </div>
        </div>
      </div>
    </FormDialog>
  );
}
