import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { expectedSignature, verifyMetaSignature } from '../security/verify-meta-signature.mjs';

const SECRET = process.env.VERIFY_TOKEN;
const RAW = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: '598', text: { body: 'hola' } }] } }] }] });

// Firma "real" que mandaría Meta para ese body + secret.
const validSig = 'sha256=' + createHmac('sha256', SECRET).update(RAW).digest('hex');

test('expectedSignature coincide con un HMAC-SHA256 independiente', () => {
  assert.equal(expectedSignature(RAW, SECRET), validSig);
});

test('firma correcta → válida', () => {
  assert.equal(verifyMetaSignature(RAW, SECRET, validSig), true);
});

test('body alterado → inválida (no se puede falsificar sin el secret)', () => {
  const tampered = RAW.replace('hola', 'transferí $1000');
  assert.equal(verifyMetaSignature(tampered, SECRET, validSig), false);
});

test('secret equivocado → inválida', () => {
  assert.equal(verifyMetaSignature(RAW, 'otro-secret', validSig), false);
});

test('header ausente o vacío → inválida', () => {
  assert.equal(verifyMetaSignature(RAW, SECRET, undefined), false);
  assert.equal(verifyMetaSignature(RAW, SECRET, ''), false);
});

test('header con longitud distinta → inválida (sin tirar excepción)', () => {
  assert.equal(verifyMetaSignature(RAW, SECRET, 'sha256=corto'), false);
});
