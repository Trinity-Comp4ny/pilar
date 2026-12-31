import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { acordoPorDia, nivelDeChuva, parametrosDeChuva } from "./chuva.ts";

const daily = (ecmwf: unknown[], gfs: unknown[], icon: unknown[], gem: unknown[]) => ({
  time: ecmwf.map((_, i) => `2027-01-0${i + 1}`),
  precipitation_sum_ecmwf_ifs025: ecmwf,
  precipitation_sum_gfs_seamless: gfs,
  precipitation_sum_icon_seamless: icon,
  precipitation_sum_gem_seamless: gem,
});

Deno.test("nível: um modelo sozinho não avisa", () => {
  assertEquals([0, 1, 2, 3, 4].map(nivelDeChuva), [null, null, "possivel", "provavel", "provavel"]);
});

Deno.test("conta só chuva de 5 mm ou mais e tira a média de quem indica chuva", () => {
  assertEquals(acordoPorDia(daily([10, 4.9], [20, 5], [6, 0], [0, 0])), [
    { data: "2027-01-01", modelos: 3, total: 4, mm: 12 },
    { data: "2027-01-02", modelos: 1, total: 4, mm: 5 },
  ]);
});

Deno.test("modelo sem dado no dia sai da conta; com menos de dois o dia some", () => {
  assertEquals(acordoPorDia(daily([8, 8], [8, null], [null, null], [null, null])), [
    { data: "2027-01-01", modelos: 2, total: 2, mm: 8 },
  ]);
});

Deno.test("resposta sem os campos dos modelos não vira 'sem chuva'", () => {
  assertEquals(acordoPorDia({ time: ["2027-01-01"], precipitation_sum: [12] }), []);
  assertEquals(acordoPorDia(undefined), []);
});

Deno.test("várias coordenadas vão na mesma consulta", () => {
  const p = parametrosDeChuva([
    { latitude: 1, longitude: 2 },
    { latitude: 3, longitude: 4 },
  ]);
  assertEquals([p.get("latitude"), p.get("longitude"), p.get("forecast_days")], ["1,3", "2,4", "7"]);
});
