import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runNode } from './harness.mjs';

const NODE = 'Extraer mensaje';

// Payload tipo Meta Cloud API con un mensaje de texto.
function metaText(text) {
  return {
    entry: [{
      changes: [{
        value: {
          metadata: { phone_number_id: '1098981059963832' },
          messages: [{ from: '59899111222', type: 'text', timestamp: '170000', text: { body: text } }],
        },
      }],
    }],
  };
}

test('texto normal → extrae from, text y whatsapp_number_id', () => {
  const out = runNode(NODE, { input: { json: metaText('hola, tengo una pérdida') } });
  assert.equal(out.length, 1);
  assert.equal(out[0].json.from, '59899111222');
  assert.equal(out[0].json.text, 'hola, tengo una pérdida');
  assert.equal(out[0].json.whatsapp_number_id, '1098981059963832');
  assert.equal(out[0].json.tipo_mensaje, 'text');
});

test('payload envuelto en .body igual se lee', () => {
  const out = runNode(NODE, { input: { json: { body: metaText('test wrap') } } });
  assert.equal(out[0].json.text, 'test wrap');
});

test('webhook de estado (sin messages) → corta el flujo con []', () => {
  const statusPayload = {
    entry: [{ changes: [{ value: { metadata: { phone_number_id: 'x' }, statuses: [{ status: 'delivered' }] } }] }],
  };
  const out = runNode(NODE, { input: { json: statusPayload } });
  assert.deepEqual(out, []);
});

test('mensaje no-texto (audio) → sentinel pidiendo que escriban', () => {
  const audio = {
    entry: [{ changes: [{ value: { metadata: { phone_number_id: 'x' }, messages: [{ from: '598', type: 'audio', audio: { id: 'a' } }] } }] }],
  };
  const out = runNode(NODE, { input: { json: audio } });
  assert.match(out[0].json.text, /no puedo leer/i);
  assert.equal(out[0].json.tipo_mensaje, 'audio');
});

test('respuesta de botón → toma button.text', () => {
  const btn = {
    entry: [{ changes: [{ value: { metadata: { phone_number_id: 'x' }, messages: [{ from: '598', type: 'button', button: { text: 'Sí, confirmar' } }] } }] }],
  };
  const out = runNode(NODE, { input: { json: btn } });
  assert.equal(out[0].json.text, 'Sí, confirmar');
});
