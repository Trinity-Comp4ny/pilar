import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Mail } from "lucide-react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { translateAuthError } from "@/lib/authErrors";
import { forgotPasswordSchema, forgotPasswordDefaultValues, type ForgotPasswordFormData } from "@/schemas";
import { AuthShell } from "@/components/auth/AuthShell";
import { TituloAuth, botaoAuth, campoAuth, VoltarAuth } from "@/components/auth/campos";

import { BusyMark } from "@/components/motion/BusyMark";

export default function ForgotPassword() {
  usePageTitle("Recuperar senha");
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");

  const form = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onChange",
    defaultValues: forgotPasswordDefaultValues,
  });

  const handleSubmit = async (values: ForgotPasswordFormData) => {
    setIsLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      toast.error("Erro ao enviar", { description: translateAuthError(error) });
      setIsLoading(false);
      return;
    }

    setSentEmail(values.email);
    setSent(true);
    setIsLoading(false);
  };

  return (
    <AuthShell titulo="Acontece com todo mundo." texto="O link chega no seu e-mail e leva direto para a senha nova.">
      {sent ? (
        <div className="animate-in fade-in duration-500">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft">
            <Mail className="h-6 w-6 text-ink" />
          </div>
          <TituloAuth titulo="Confira seu e-mail">
            Mandamos o link para criar uma senha nova para{" "}
            <strong className="font-semibold text-ink">{sentEmail}</strong>.
          </TituloAuth>
          <p className="text-sm text-muted-foreground">Não chegou em alguns minutos? Confira o spam.</p>
        </div>
      ) : (
        <>
          <TituloAuth titulo="Recuperar a senha">
            Informe seu e-mail e mandamos um link para criar uma senha nova.
          </TituloAuth>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-5">
              <FormField
                control={form.control}
                name="email"
                render={({ field, fieldState }) => (
                  <FormItem className="space-y-2">
                    <FormLabel className="text-ink-soft">E-mail de trabalho</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="email"
                        autoComplete="email"
                        placeholder="seu@empresa.com"
                        className={campoAuth}
                        autoFocus
                      />
                    </FormControl>
                    {fieldState.error ? (
                      <FormMessage />
                    ) : (
                      <FormDescription className="text-xs">Use o e-mail cadastrado da sua conta.</FormDescription>
                    )}
                  </FormItem>
                )}
              />

              <Button variant="brand" className={botaoAuth} type="submit" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <BusyMark className="mr-2 h-4 w-4" /> Enviando...
                  </>
                ) : (
                  "Enviar link de recuperação"
                )}
              </Button>
            </form>
          </Form>
        </>
      )}
      <VoltarAuth to="/login">Voltar para o login</VoltarAuth>
    </AuthShell>
  );
}
