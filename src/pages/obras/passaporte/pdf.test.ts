import { describe, expect, it } from "vitest";
import type { Planta } from "@/pages/obras/lib/planta";
import { montarPassaporte } from "./conteudo";
import { ambiente, foto, item, obraExemplo } from "./exemplos.fixture";
import { gerarPassaportePdf, type FotoPronta } from "./pdf";

const JPEG =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDACgcHiMeGSgjISMtKygwPGRBPDc3PHtYXUlkkYCZlo+AjIqgtObDoKrarYqMyP/L2u71////m8H////6/+b9//j/2wBDASstLTw1PHZBQXb4pYyl+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj/wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDFooooA//Z";

const pronta: FotoPronta = { dataUrl: JPEG, largura: 800, altura: 600 };
const escritorio = { nome: "Escritório Demo" };
const vazio = { ambientes: [], itens: [], fotos: [] };

/** jsdom: o Blob não tem text(). */
const ler = (blob: Blob) =>
  new Promise<string>((ok) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result));
    leitor.readAsText(blob, "latin1");
  });
const paginas = async (blob: Blob) => ((await ler(blob)).match(/\/Type \/Page\b(?!s)/g) ?? []).length;

const quadrado = (n: string, x: number) => ({
  n,
  x: x + 2,
  y: 2,
  poly: [
    [
      [x, 0],
      [x + 4, 0],
      [x + 4, 4],
      [x, 4],
    ],
  ],
});
const pavimento = (nome: string) => ({
  nome,
  base: [
    [0, 0, 8, 0],
    [8, 0, 8, 4],
    [8, 4, 0, 4],
    [0, 4, 0, 0],
  ],
  comodos: [quadrado("Sala", 0), quadrado("BH", 4), { n: "Solto", x: 1, y: 1 }],
});
const planta = { obra: "o1", pavs: [pavimento("Térreo"), pavimento("Superior")] } as unknown as Planta;

describe("gerarPassaportePdf", () => {
  it("vazio tem capa e a página que explica o documento", async () => {
    const conteudo = montarPassaporte(obraExemplo, vazio);
    const pdf = await gerarPassaportePdf({ conteudo, escritorio, fotos: new Map(), capa: null, planta: null });
    expect(await paginas(pdf)).toBe(2);
  });

  it("uma página por ambiente, mais garantias e a planta", async () => {
    const conteudo = montarPassaporte(obraExemplo, {
      ambientes: [
        ambiente("a1", "Sala", { observacoes: "Tinta guardada" }),
        ambiente("a2", "Banho"),
        ambiente("a3", "Varanda"),
      ],
      itens: [
        item("material", "Porcelanato", { ambiente_id: "a1", onde: "Piso" }),
        item("garantia", "Box", { ambiente_id: "a2" }),
        item("manutencao", "Rejunte"),
      ],
      fotos: [foto("f0", null, "capa.jpg"), foto("f1", "a1", "1.jpg", "Parede da pia")],
    });
    const nomes = [{ pavimento: "Térreo", nome_lido: "BH", x: 6, y: 2, nome: "Banho" }];
    const pdf = await gerarPassaportePdf({
      conteudo,
      escritorio,
      fotos: new Map([["1.jpg", pronta]]),
      capa: pronta,
      planta: { planta, nomes, lidaEm: "2026-12-05T12:00:00Z" },
    });
    // capa, Sala, Banho, garantias e manutenção, e uma por pavimento da planta
    expect(await paginas(pdf)).toBe(6);
  });

  it("ambiente com muita foto continua na página seguinte", async () => {
    const fotos = Array.from({ length: 30 }, (_, i) => foto(`f${i}`, "a1", `${i}.jpg`, i % 2 ? "Parede" : "Forro"));
    const conteudo = montarPassaporte(obraExemplo, { ambientes: [ambiente("a1", "Sala")], itens: [], fotos });
    const pdf = await gerarPassaportePdf({
      conteudo,
      escritorio,
      fotos: new Map(fotos.map((f) => [f.path, pronta])),
      capa: null,
      planta: null,
    });
    expect(await paginas(pdf)).toBeGreaterThan(3);
  });

  it("não sai com foto faltando em silêncio", async () => {
    const conteudo = montarPassaporte(obraExemplo, {
      ambientes: [ambiente("a1", "Sala")],
      itens: [item("manutencao", "Calha")],
      fotos: [foto("f1", "a1", "1.jpg")],
    });
    await expect(
      gerarPassaportePdf({ conteudo, escritorio, fotos: new Map(), capa: null, planta: null })
    ).rejects.toThrow("Foto do passaporte sem arquivo");
  });
});
