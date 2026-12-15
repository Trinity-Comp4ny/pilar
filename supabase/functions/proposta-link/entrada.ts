import { z } from "../_shared/schemas.ts";

const token = z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i);

export const propostaLinkSchema = z.discriminatedUnion("acao", [
  z.object({ token, acao: z.enum(["abrir", "aceitar"]) }),
  z.object({ token, acao: z.literal("ajuste"), mensagem: z.string().trim().min(1).max(2000) }),
]);
