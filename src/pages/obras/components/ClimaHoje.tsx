import { CloudRain, CloudSun } from "lucide-react";
import { usePrevisao } from "@/pages/obras/hooks/useAlertasClima";
import { horaDaChuva } from "@/pages/obras/lib/clima";

/** "Hoje 27°, chuva às 14h" no cabeçalho da obra. Sem localização ou sem previsão, não aparece. */
export function ClimaHoje({
  latitude,
  longitude,
}: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
}) {
  const { data } = usePrevisao(latitude, longitude);
  const dia = data?.dias[0];
  if (!data || !dia) return null;
  const chuva = horaDaChuva(data.horas, dia.data);
  const Icone = chuva ? CloudRain : CloudSun;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icone className="h-3.5 w-3.5" aria-hidden="true" />
      Hoje {data.atual.temp}°, {chuva ? `chuva às ${chuva}` : "sem chuva prevista"}
    </span>
  );
}
