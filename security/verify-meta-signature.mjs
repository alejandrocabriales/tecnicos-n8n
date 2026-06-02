// Validación de la firma de webhooks de Meta (WhatsApp Cloud API).
//
// Meta firma cada webhook con HMAC-SHA256 sobre el BODY CRUDO (los bytes exactos del
// request, no el JSON re-parseado), usando el App Secret de la app de Meta, y lo manda
// en el header:  X-Hub-Signature-256: sha256=<hex>
//
// Esta es la implementación de referencia (Node puro, testeada). El Code node de n8n
// debe replicar esta MISMA lógica. Cuando se cablee en el workflow, agregar un test L1
// que lea el jsCode del nodo (ver test/harness.mjs) para mantener cero drift.

import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Computa la firma esperada para un body crudo.
 * @param {string|Buffer} rawBody  bytes exactos del request
 * @param {string} appSecret       App Secret de Meta
 * @returns {string} "sha256=<hex>"
 */
export function expectedSignature(rawBody, appSecret) {
  const hex = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return `sha256=${hex}`;
}

/**
 * Verifica el header X-Hub-Signature-256 contra el body crudo.
 * Comparación en tiempo constante para evitar timing attacks.
 * @param {string|Buffer} rawBody
 * @param {string} appSecret
 * @param {string|undefined} signatureHeader  valor de x-hub-signature-256
 * @returns {boolean}
 */
export function verifyMetaSignature(rawBody, appSecret, signatureHeader) {
  if (!signatureHeader || typeof signatureHeader !== 'string') return false;
  const expected = expectedSignature(rawBody, appSecret);
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  // timingSafeEqual exige misma longitud → si difieren, no es válida.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
