import { assertEquals, assertThrows } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { agruparPorLocal, emLotes, lerPrevisoes, linhasDaPrevisao, urlDaPrevisao } from "./regras.ts";

const obra = (id: string, latitude: number, longitude = 0) => ({ id, empresa_id: "e", latitude, longitude });
const resposta = (mm: number) => ({
  daily: {
    time: ["2027-01-01"],
    precipitation_sum_ecmwf_ifs025: [mm],
    precipitation_sum_gfs_seamless: [mm],
    precipitation_sum_icon_seamless: [0],
    precipitation_sum_gem_seamless: [0],
  },
});

Deno.test("obras da mesma cidade fazem uma consulta só", () => {
  const locais = agruparPorLocal([obra("a", 1), obra("b", 2), obra("c", 1)]);
  assertEquals(
    locais.map((l) => l.obras.map((o) => o.id)),
    [["a", "c"], ["b"]]
  );
});

Deno.test("lotes não perdem item", () => {
  assertEquals(emLotes([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assertEquals(emLotes([], 2), []);
});

Deno.test("a chave comercial só vai para o host comercial", () => {
  const locais = agruparPorLocal([obra("a", 1)]);
  const semChave = new URL(urlDaPrevisao(locais, ""));
  const comChave = new URL(urlDaPrevisao(locais, "k"));
  assertEquals([semChave.host, semChave.searchParams.get("apikey")], ["api.open-meteo.com", null]);
  assertEquals([comChave.host, comChave.searchParams.get("apikey")], ["customer-api.open-meteo.com", "k"]);
});

Deno.test("cada obra recebe a previsão do próprio lugar", () => {
  const locais = agruparPorLocal([obra("a", 1), obra("b", 2), obra("c", 1)]);
  const linhas = linhasDaPrevisao(locais, lerPrevisoes([resposta(10), resposta(0)], 2), "agora");
  assertEquals(
    linhas.map((l) => [l.obra_id, l.latitude, l.modelos_chuva, l.modelos_total, l.chuva_mm]),
    [
      ["a", 1, 2, 4, 10],
      ["c", 1, 2, 4, 10],
      ["b", 2, 0, 4, 0],
    ]
  );
});

Deno.test("um lugar só volta como objeto; contagem errada ou sem modelos é erro", () => {
  assertEquals(lerPrevisoes(resposta(10), 1).length, 1);
  assertThrows(() => lerPrevisoes([resposta(1)], 2), Error, "esperava 2");
  assertThrows(() => lerPrevisoes({ daily: { time: ["2027-01-01"] } }, 1), Error, "sem os campos");
});
