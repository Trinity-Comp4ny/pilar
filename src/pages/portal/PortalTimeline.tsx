import { rotuloStatusDisciplina } from "@/lib/disciplinaStatus";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/EmptyState";

export interface TimelineDisciplina {
  disciplina: string;
  status?: string;
}

export function TimelineContent({ disciplinas }: { disciplinas: TimelineDisciplina[] }) {
  const total = disciplinas.length;
  const concluidas = disciplinas.filter((d) => d.status === "Concluído").length;
  const progress = total > 0 ? Math.round((concluidas / total) * 100) : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-6">
          <h3 className="text-sm font-semibold mb-3">Progresso Geral</h3>
          <div
            className="w-full bg-muted rounded-full h-3 mb-2"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progresso geral do projeto"
          >
            <div className="bg-brand h-3 rounded-full transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">
            {progress}% concluído · {concluidas} de {total} etapas
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h3 className="text-sm font-semibold mb-4">Etapas do Projeto</h3>
          {disciplinas.length === 0 ? (
            <EmptyState compact title="Nenhuma etapa cadastrada." />
          ) : (
            <div className="relative">
              {disciplinas.map((d, i) => {
                const statusNorm = (d.status ?? "").toLowerCase();
                const isConcluido = statusNorm === "concluído";
                const isAndamento = statusNorm === "em andamento";
                const isPausada = statusNorm === "pausada";
                return (
                  <div key={d.disciplina ?? i} className="flex gap-4 mb-4 last:mb-0">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-3 h-3 rounded-full ${isConcluido ? "bg-brand" : isAndamento ? "bg-status-progress" : isPausada ? "bg-status-paused" : "bg-status-unknown"}`}
                      />
                      {i < disciplinas.length - 1 && <div className="w-0.5 flex-1 bg-muted mt-1" />}
                    </div>
                    <div className="flex-1 pb-2">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium" title="Área do projeto">
                          {d.disciplina}
                        </p>
                        <Badge variant={isConcluido ? "default" : "secondary"} className="text-xs">
                          {rotuloStatusDisciplina(d.status)}
                        </Badge>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
