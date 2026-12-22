import { useId, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { verifyCurrentPassword } from "@/lib/supabase";
import { passwordSchema } from "@/lib/passwordPolicy";
import { translateAuthError } from "@/lib/authErrors";
import { PasswordRequirements } from "@/components/PasswordRequirements";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound } from "lucide-react";

import { BusyMark } from "@/components/motion/BusyMark";

type Props = { currentEmail: string };

export function PasswordChangeCard({ currentEmail }: Props) {
  const [editing, setEditing] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [saving, setSaving] = useState(false);
  // Ids únicos para ligar cada Label ao seu campo (leitor de tela e clique no rótulo).
  const idBase = useId();
  const ids = { atual: `${idBase}-atual`, nova: `${idBase}-nova`, confirmar: `${idBase}-confirmar` };

  const reset = () => {
    setCurrentPwd("");
    setNewPwd("");
    setConfirmPwd("");
    setEditing(false);
  };

  const handleSave = async () => {
    const policy = passwordSchema.safeParse(newPwd);
    if (!policy.success) {
      toast.error("Senha nova não atende aos requisitos", { description: policy.error.issues[0]?.message });
      return;
    }
    if (newPwd !== confirmPwd) {
      toast.error("As senhas não coincidem");
      return;
    }
    if (!currentEmail) {
      toast.error("Email não disponível");
      return;
    }

    setSaving(true);
    try {
      const reauthErr = await verifyCurrentPassword(currentEmail, currentPwd);
      if (reauthErr) {
        toast.error(
          reauthErr.code === "invalid_credentials" ? "Senha atual incorreta" : "Erro ao confirmar a senha atual",
          {
            description: reauthErr.code === "invalid_credentials" ? undefined : translateAuthError(reauthErr),
          }
        );
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPwd });
      if (error) throw error;
      toast.success("Senha atualizada");
      reset();
    } catch (err) {
      toast.error("Erro ao trocar senha", { description: translateAuthError(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border border-black/5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" />
          Senha
        </CardTitle>
        <CardDescription>Atualizar exige confirmação da senha atual</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {editing ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor={ids.atual}>Senha atual</Label>
              <Input
                id={ids.atual}
                type="password"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                autoComplete="current-password"
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={ids.nova}>Nova senha</Label>
              <Input
                id={ids.nova}
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                autoComplete="new-password"
                disabled={saving}
              />
              <PasswordRequirements password={newPwd} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={ids.confirmar}>Confirmar nova senha</Label>
              <Input
                id={ids.confirmar}
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                autoComplete="new-password"
                disabled={saving}
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={reset} disabled={saving}>
                Cancelar
              </Button>
              <Button onClick={handleSave} disabled={saving} variant="brand">
                {saving ? <BusyMark className="h-4 w-4" /> : "Salvar"}
              </Button>
            </div>
          </>
        ) : (
          <Button variant="outline" onClick={() => setEditing(true)}>
            Trocar senha
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
