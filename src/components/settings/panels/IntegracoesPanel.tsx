import logoChatgpt from "@/assets/marcas/chatgpt.svg";
import logoClaude from "@/assets/marcas/claude.svg";
import logoAgenda from "@/assets/marcas/google-agenda.svg";
import logoDrive from "@/assets/marcas/google-drive.svg";
import { LinhaAutodesk } from "../Autodesk";
import { PedidosDoApp } from "../PedidosDoApp";
import { type AppDeIa, revogarConexao, useAppsDeIa } from "../integracoes/appsDeIa";
import { DetalheApp } from "../integracoes/DetalheApp";
import { Linha } from "../integracoes/Linha";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Bot, CheckCircle2, FolderOpen, Video } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { usePermissions } from "@/hooks/usePermissions";
import { CHAVE_STATUS_DRIVE, useStatusDrive } from "@/hooks/useGoogleDrive";
import { conectarGoogleDrive, desconectarDrive } from "@/lib/googleDrive";
import { getSafeErrorMessage } from "@/lib/safeError";
import { formatDateTime } from "@/lib/format";
import {
  CHAVE_AGENDAS_DA_CONTA,
  CHAVE_EVENTOS_AGENDA,
  CHAVE_STATUS_AGENDA,
  useAgendasDaConta,
  useStatusAgenda,
} from "@/hooks/useGoogleAgenda";
import {
  type AgendaDaConta,
  OPCOES_AVISO,
  OPCOES_COMPARTILHAMENTO,
  type CompartilhamentoAgenda,
  definirCompartilhamento,
  conectarGoogleAgenda,
  definirAgendaVisivel,
  definirAvisoPadrao,
  desconectarAgenda,
  sincronizarAgenda,
} from "@/lib/googleAgenda";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Claude e ChatGPT têm linha fixa; o nome vem do próprio app na conexão.
const APPS_CONHECIDOS = [
  {
    nome: "Claude",
    logo: logoClaude,
    padrao: /claude/i,
    abrir: "https://claude.ai/customize/connectors",
    passo: "No Claude, abra Personalizar > Conectores, adicione um conector personalizado e cole este endereço.",
  },
  {
    nome: "ChatGPT",
    logo: logoChatgpt,
    padrao: /chatgpt|openai/i,
    abrir: "https://chatgpt.com/",
    passo: "No ChatGPT, abra as configurações de apps, crie um app com MCP e cole este endereço.",
  },
];
type AppConhecido = (typeof APPS_CONHECIDOS)[number];
const logoDoApp = (nome: string) => APPS_CONHECIDOS.find((c) => c.padrao.test(nome))?.logo;

/** Endereço do conector MCP, o que a pessoa cola no app de IA. */
const enderecoDoConector = () =>
  import.meta.env.VITE_MCP_URL || `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mcp`;

type Tela = { tipo: "lista" } | { tipo: "agenda" } | { tipo: "app" | "historico"; nome: string };

// Integrações: uma linha por serviço; o que tem ajuste abre numa tela própria.
export function IntegracoesPanel() {
  const [tela, setTela] = useState<Tela>({ tipo: "lista" });
  const [desconectar, setDesconectar] = useState<AppDeIa | null>(null);
  const [desconectando, setDesconectando] = useState(false);
  const [conectar, setConectar] = useState<AppConhecido | null>(null);
  const apps = useAppsDeIa();
  const aberto = "nome" in tela ? apps.data?.find((a) => a.nome === tela.nome) : undefined;
  const outras = (apps.data ?? []).filter((a) => a !== aberto).flatMap((a) => [a.atual, ...a.antigas].map((c) => c.id));

  const revogar = async () => {
    if (!desconectar) return;
    setDesconectando(true);
    try {
      for (const { id } of [desconectar.atual, ...desconectar.antigas]) await revogarConexao(id);
      toast.success("Aplicativo desconectado");
      setDesconectar(null);
    } catch {
      toast.error("Não foi possível desconectar", { description: "Tente novamente." });
    } finally {
      await apps.refetch();
      setDesconectando(false);
    }
  };

  if (tela.tipo === "agenda")
    return (
      <Sub titulo="Google Agenda" onVoltar={() => setTela({ tipo: "lista" })}>
        <AjustesAgenda />
      </Sub>
    );
  if (tela.tipo === "historico" && aberto)
    return (
      <Sub titulo={`Histórico do ${aberto.nome}`} onVoltar={() => setTela({ tipo: "app", nome: aberto.nome })}>
        <PedidosDoApp excluir={outras} completo />
      </Sub>
    );
  if (tela.tipo === "app" && aberto)
    return (
      <Sub titulo={aberto.nome} onVoltar={() => setTela({ tipo: "lista" })}>
        <DetalheApp
          app={aberto}
          outras={outras}
          onMudou={() => apps.refetch()}
          onVerHistorico={() => setTela({ tipo: "historico", nome: aberto.nome })}
        />
      </Sub>
    );

  // Sem a resposta das conexões não dá para saber o estado: a forma da lista espera no lugar.
  if (apps.isLoading) return <Esqueleto forma="lista" linhas={5} label="Carregando integrações" />;

  const conectadas = apps.data ?? [];
  const linhaConectada = (app: AppDeIa) => (
    <Linha
      key={app.nome}
      icone={Bot}
      logo={logoDoApp(app.nome)}
      nome={app.nome}
      tom="done"
      estado="Conectado"
      onAbrir={() => setTela({ tipo: "app", nome: app.nome })}
      menu={[
        { rotulo: "Gerenciar", onSelecionar: () => setTela({ tipo: "app", nome: app.nome }) },
        { rotulo: "Desconectar", onSelecionar: () => setDesconectar(app) },
      ]}
    />
  );

  return (
    <>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card" aria-label="Integrações">
        {APPS_CONHECIDOS.map((conhecido) => {
          const deste = conectadas.filter((a) => conhecido.padrao.test(a.nome));
          if (deste.length) return deste.map(linhaConectada);
          return (
            <Linha
              key={conhecido.nome}
              icone={Bot}
              logo={conhecido.logo}
              nome={conhecido.nome}
              tom={apps.isError ? "danger" : "neutral"}
              estado={apps.isError ? "Sem resposta agora" : "Não conectado"}
              acao={
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={apps.isError ? `Tentar ${conhecido.nome} novamente` : `Conectar ${conhecido.nome}`}
                  onClick={() => (apps.isError ? void apps.refetch() : setConectar(conhecido))}
                >
                  {apps.isError ? "Tentar novamente" : "Conectar"}
                </Button>
              }
            />
          );
        })}
        {conectadas.filter((a) => !APPS_CONHECIDOS.some((c) => c.padrao.test(a.nome))).map(linhaConectada)}
        <LinhaAgenda onGerenciar={() => setTela({ tipo: "agenda" })} />
        <LinhaDrive />
        <LinhaAutodesk />
      </ul>
      <ConfirmDialog
        open={!!desconectar}
        onOpenChange={(open) => {
          if (!open && !desconectando) setDesconectar(null);
        }}
        title="Desconectar aplicativo?"
        description="O app perde o acesso à sua conta."
        itemName={desconectar?.nome}
        confirmText="Desconectar"
        variant="destructive"
        loading={desconectando}
        keepOpen
        onConfirm={() => void revogar()}
      />
      <ConectarApp
        app={conectar}
        onFechar={() => {
          setConectar(null);
          void apps.refetch();
        }}
      />
    </>
  );
}

/** A conexão começa no app de IA: a Pilar entrega o endereço e abre o app. */
function ConectarApp({ app, onFechar }: { app: AppConhecido | null; onFechar: () => void }) {
  const endereco = enderecoDoConector();
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(endereco);
      toast.success("Endereço copiado");
    } catch {
      toast.error("Não foi possível copiar", { description: "Selecione o endereço e copie." });
    }
  };
  return (
    <Dialog open={!!app} onOpenChange={(open) => !open && onFechar()}>
      <DialogContent className="max-w-md z-70" overlayClassName="z-70">
        <DialogHeader>
          <DialogTitle>Conectar o {app?.nome}</DialogTitle>
          <DialogDescription>{app?.passo}</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly value={endereco} aria-label="Endereço do conector" onFocus={(e) => e.target.select()} />
          <Button variant="outline" onClick={() => void copiar()}>
            Copiar
          </Button>
        </div>
        <DialogFooter>
          <Button variant="brand" asChild>
            <a href={app?.abrir} target="_blank" rel="noopener noreferrer">
              Abrir o {app?.nome}
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Sub({ titulo, onVoltar, children }: { titulo: string; onVoltar: () => void; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Voltar" onClick={onVoltar}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h3 className="text-lg font-medium text-ink">{titulo}</h3>
      </div>
      {children}
    </div>
  );
}

/** Conexão do Google Agenda, usada pela linha e pela tela de ajustes. */
function useAcoesAgenda() {
  const queryClient = useQueryClient();
  const [conectando, setConectando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [desconectando, setDesconectando] = useState(false);

  const conectar = async () => {
    setConectando(true);
    try {
      await conectarGoogleAgenda();
    } catch (e) {
      setConectando(false);
      toast.error("Não foi possível conectar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  const desconectar = async () => {
    setDesconectando(true);
    try {
      await desconectarAgenda();
      toast.success("Google Agenda desconectado", { description: "Nada foi alterado na sua agenda." });
      queryClient.invalidateQueries({ queryKey: CHAVE_STATUS_AGENDA });
      queryClient.invalidateQueries({ queryKey: CHAVE_EVENTOS_AGENDA });
      queryClient.invalidateQueries({ queryKey: CHAVE_AGENDAS_DA_CONTA });
      setConfirmar(false);
    } catch (e) {
      toast.error("Não foi possível desconectar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    } finally {
      setDesconectando(false);
    }
  };

  const dialogo = (
    <ConfirmDialog
      open={confirmar}
      onOpenChange={setConfirmar}
      onConfirm={desconectar}
      loading={desconectando}
      variant="destructive"
      title="Desconectar o Google Agenda?"
      description="As reuniões saem da Agenda da Pilar e os avisos param. Nada muda na sua agenda do Google."
      confirmText="Desconectar"
    />
  );
  return { conectar, conectando, pedirDesconexao: () => setConfirmar(true), dialogo };
}

function LinhaAgenda({ onGerenciar }: { onGerenciar: () => void }) {
  const { data: status, isLoading, isError } = useStatusAgenda();
  const { conectar, conectando, pedirDesconexao, dialogo } = useAcoesAgenda();
  const conectado = !!status?.conectado;
  const recusado = conectado && !!status?.reconectar;
  return (
    <>
      <Linha
        icone={Video}
        logo={logoAgenda}
        nome="Google Agenda"
        tom={isError || recusado ? "danger" : conectado ? "done" : "neutral"}
        estado={
          isLoading
            ? "Verificando"
            : isError
              ? "Sem resposta agora"
              : recusado
                ? "Conecte de novo"
                : conectado
                  ? `Conectado · ${status.email}`
                  : "Não conectado"
        }
        onAbrir={conectado ? onGerenciar : undefined}
        acao={
          !isLoading && !isError && (!conectado || recusado) ? (
            <Button
              variant={recusado ? "brand" : "outline"}
              size="sm"
              aria-label="Conectar Google Agenda"
              loading={conectando}
              onClick={conectar}
            >
              Conectar
            </Button>
          ) : null
        }
        menu={
          conectado
            ? [
                { rotulo: "Gerenciar", onSelecionar: onGerenciar },
                { rotulo: "Desconectar", onSelecionar: pedirDesconexao },
              ]
            : undefined
        }
      />
      {dialogo}
    </>
  );
}

/** Google Agenda: pessoal. Cada um conecta a própria conta e escolhe quem da empresa vê a sua agenda. */
function AjustesAgenda() {
  const queryClient = useQueryClient();
  const { data: status, isLoading, isError } = useStatusAgenda();
  const { conectar, conectando, pedirDesconexao, dialogo } = useAcoesAgenda();
  const [salvandoAviso, setSalvandoAviso] = useState(false);
  const conectadoOk = !!status?.conectado && !status.reconectar;
  const { data: agendas = [] } = useAgendasDaConta(conectadoOk);
  const [mudandoAgenda, setMudandoAgenda] = useState<string | null>(null);

  // Ligar traz as reuniões na hora (sincroniza); desligar já tira as reuniões no banco.
  const alternarAgenda = async (agenda: AgendaDaConta, visivel: boolean) => {
    setMudandoAgenda(agenda.id);
    try {
      await definirAgendaVisivel(agenda.id, visivel);
      if (visivel) await sincronizarAgenda();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: CHAVE_AGENDAS_DA_CONTA }),
        queryClient.invalidateQueries({ queryKey: CHAVE_EVENTOS_AGENDA }),
      ]);
    } catch (e) {
      toast.error("Não foi possível mudar a agenda", { description: getSafeErrorMessage(e, "Tente de novo.") });
    } finally {
      setMudandoAgenda(null);
    }
  };

  const mudarAviso = async (valor: string) => {
    setSalvandoAviso(true);
    try {
      await definirAvisoPadrao(valor === "-1" ? null : Number(valor));
      await queryClient.invalidateQueries({ queryKey: CHAVE_STATUS_AGENDA });
      toast.success("Aviso das reuniões atualizado");
    } catch (e) {
      toast.error("Não foi possível salvar o aviso", { description: getSafeErrorMessage(e, "Tente de novo.") });
    } finally {
      setSalvandoAviso(false);
    }
  };

  const [salvandoModo, setSalvandoModo] = useState(false);
  const mudarModo = async (valor: string) => {
    setSalvandoModo(true);
    try {
      await definirCompartilhamento(valor as CompartilhamentoAgenda);
      await queryClient.invalidateQueries({ queryKey: CHAVE_STATUS_AGENDA });
      toast.success("Quem vê a sua agenda foi atualizado");
    } catch (e) {
      toast.error("Não foi possível salvar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    } finally {
      setSalvandoModo(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        {isLoading ? (
          <Esqueleto forma="texto" linhas={2} label="Carregando a conexão" />
        ) : isError ? (
          <p className="text-sm text-danger-strong">Não foi possível ver o status da conexão.</p>
        ) : status?.conectado && status.reconectar ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-lg border border-warning-mid-border bg-warning-soft px-3 py-2.5 text-sm text-warning-strong">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                O Google recusou o acesso a <strong>{status.email}</strong>. Conecte de novo para voltar a receber os
                avisos.
              </p>
            </div>
            <Button variant="brand" onClick={conectar} loading={conectando}>
              Reconectar Google Agenda
            </Button>
          </div>
        ) : status?.conectado ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-lg border border-positive/20 bg-positive/10 px-3 py-2.5 text-sm text-positive-strong">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Conectado a <strong>{status.email}</strong>
                {status.sincronizadoEm ? `. Atualizado em ${formatDateTime(status.sincronizadoEm)}` : ""}.
              </p>
            </div>
            {agendas.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-ink">Agendas que aparecem na Pilar</p>
                <ul className="space-y-1" aria-label="Agendas do Google">
                  {agendas.map((a) => (
                    <li key={a.id}>
                      <label htmlFor={`agenda-${a.id}`} className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                        <Checkbox
                          id={`agenda-${a.id}`}
                          checked={a.visivel}
                          disabled={mudandoAgenda !== null}
                          onCheckedChange={(v) => void alternarAgenda(a, v === true)}
                        />
                        {/* Cor que a agenda tem no Google: dado do usuário, não token de tema. */}
                        <span
                          aria-hidden
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-border"
                          style={a.cor ? { backgroundColor: a.cor } : undefined}
                        />
                        <span className="truncate text-ink">{a.nome}</span>
                        {a.principal && <span className="text-xs text-muted-foreground">principal</span>}
                        {!a.pode_editar && <span className="text-xs text-muted-foreground">só leitura</span>}
                      </label>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Pessoal, trabalho, compartilhadas: todas as agendas da sua conta. Desligar tira as reuniões dela da
                  Pilar e para os avisos.
                </p>
              </div>
            )}
            <div className="max-w-xs space-y-1.5">
              <Label>Quem da empresa vê a minha agenda</Label>
              <Select value={status.compartilhamento} onValueChange={mudarModo} disabled={salvandoModo}>
                <SelectTrigger className="h-9" aria-label="Quem da empresa vê a minha agenda">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPCOES_COMPARTILHAMENTO.map((o) => (
                    <SelectItem key={o.valor} value={o.valor}>
                      {o.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {OPCOES_COMPARTILHAMENTO.find((o) => o.valor === status.compartilhamento)?.ajuda} Descrição, convidados
                e links nunca aparecem.
              </p>
            </div>
            <div className="max-w-xs space-y-1.5">
              <Label>Avisar antes das reuniões</Label>
              <Select
                value={status.lembreteMinutos === null ? "-1" : String(status.lembreteMinutos)}
                onValueChange={mudarAviso}
                disabled={salvandoAviso}
              >
                <SelectTrigger className="h-9" aria-label="Avisar antes das reuniões">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPCOES_AVISO.map((o) => (
                    <SelectItem key={o.valor} value={String(o.valor)}>
                      {o.rotulo}
                    </SelectItem>
                  ))}
                  <SelectItem value="-1">Não avisar</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Vale para as reuniões sem aviso próprio. O aviso de cada reunião muda na própria reunião.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={pedirDesconexao}>
              Desconectar
            </Button>
          </div>
        ) : (
          <Button variant="brand" onClick={conectar} loading={conectando}>
            Conectar Google Agenda
          </Button>
        )}
      </CardContent>

      {dialogo}
    </Card>
  );
}

function LinhaDrive() {
  const { isAdmin } = usePermissions();
  const queryClient = useQueryClient();
  const { data: status, isLoading, isError } = useStatusDrive();
  const [conectando, setConectando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [desconectando, setDesconectando] = useState(false);

  const conectar = async () => {
    setConectando(true);
    try {
      await conectarGoogleDrive();
    } catch (e) {
      setConectando(false);
      toast.error("Não foi possível conectar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  const desconectar = async () => {
    setDesconectando(true);
    try {
      await desconectarDrive();
      toast.success("Google Drive desconectado", { description: "Os arquivos continuam no Drive." });
      queryClient.invalidateQueries({ queryKey: CHAVE_STATUS_DRIVE });
      setConfirmar(false);
    } catch (e) {
      toast.error("Não foi possível desconectar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    } finally {
      setDesconectando(false);
    }
  };

  const conectado = !!status?.conectado;
  return (
    <>
      <Linha
        icone={FolderOpen}
        logo={logoDrive}
        nome="Google Drive"
        tom={isError ? "danger" : conectado ? "done" : "neutral"}
        estado={
          isLoading
            ? "Verificando"
            : isError
              ? "Sem resposta agora"
              : conectado
                ? `Conectado · ${status?.email}`
                : isAdmin
                  ? "Não conectado"
                  : "Peça ao admin para conectar"
        }
        acao={
          !isLoading && !isError && !conectado && isAdmin ? (
            <Button
              variant="outline"
              size="sm"
              aria-label="Conectar Google Drive"
              loading={conectando}
              onClick={conectar}
            >
              Conectar
            </Button>
          ) : null
        }
        menu={conectado && isAdmin ? [{ rotulo: "Desconectar", onSelecionar: () => setConfirmar(true) }] : undefined}
      />
      <ConfirmDialog
        open={confirmar}
        onOpenChange={setConfirmar}
        onConfirm={desconectar}
        loading={desconectando}
        variant="destructive"
        title="Desconectar o Google Drive?"
        description="A aba Arquivos dos projetos para de mostrar as pastas. Nada é apagado: os arquivos continuam no Drive da conta conectada."
        confirmText="Desconectar"
      />
    </>
  );
}
