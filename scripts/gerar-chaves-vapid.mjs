#!/usr/bin/env node
// Gera um par de chaves VAPID para a notificação do sistema (Web Push).
//
// Uso: node scripts/gerar-chaves-vapid.mjs
//
// A pública vai em dois lugares (não é segredo): VITE_VAPID_PUBLIC_KEY no build
// do app e o secret VAPID_PUBLIC_KEY da edge function notificacoes-push. A
// privada só no secret VAPID_PRIVATE_KEY. Um par por ambiente (staging, produção):
// trocar o par invalida os aparelhos já inscritos, que precisam ativar de novo.
import { createECDH } from "node:crypto";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
console.log(`VAPID_PUBLIC_KEY=${ecdh.getPublicKey().toString("base64url")}`);
console.log(`VAPID_PRIVATE_KEY=${ecdh.getPrivateKey().toString("base64url")}`);
