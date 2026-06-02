import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runNode } from './harness.mjs';

const NODE = 'Parsear LLM';

// Arma la entrada: la respuesta cruda del LLM (OpenRouter) + los mocks de nodos previos.
function run({ llm, previos = {}, userMsg = '' }) {
  return runNode(NODE, {
    input: { json: { choices: [{ message: { content: JSON.stringify(llm) } }] } },
    nodes: {
      'Leer/crear conversación': { json: { datos: previos } },
      'Extraer mensaje': { json: { text: userMsg } },
    },
  });
}

test('BUG#1b merge: datos null NO pisan lo ya acumulado', () => {
  const out = run({
    previos: { nombre: 'Ale', problema: 'pérdida de agua' },
    llm: { respuesta: '¿en qué zona?', datos: { nombre: null, problema: null, zona: 'Pocitos', urgencia: null } },
    userMsg: 'en Pocitos',
  });
  const d = out[0].json.datos;
  assert.equal(d.nombre, 'Ale');
  assert.equal(d.problema, 'pérdida de agua');
  assert.equal(d.zona, 'Pocitos');
});

test('urgencia se normaliza en código', () => {
  const base = { respuesta: 'ok', datos: { nombre: 'A', problema: 'p', zona: 'z' } };
  assert.equal(run({ llm: { ...base, datos: { ...base.datos, urgencia: 'true' } } })[0].json.datos.urgencia, 'alta');
  assert.equal(run({ llm: { ...base, datos: { ...base.datos, urgencia: 'urgente' } } })[0].json.datos.urgencia, 'alta');
  assert.equal(run({ llm: { ...base, datos: { ...base.datos, urgencia: 'cualquiercosa' } } })[0].json.datos.urgencia, 'media');
  assert.equal(run({ llm: { ...base, datos: { ...base.datos, urgencia: 'baja' } } })[0].json.datos.urgencia, 'baja');
});

test('BUG LOOP: ya tenía los 3 datos + user dice "dale" → confirmado y lead_completo', () => {
  const out = run({
    previos: { nombre: 'Ale', problema: 'baño tapado', zona: 'Centro' },
    llm: { respuesta: 'genial', datos: {} },
    userMsg: 'dale',
  });
  assert.equal(out[0].json.datos.confirmado, true);
  assert.equal(out[0].json.lead_completo, true);
});

test('palabra negativa ("no") con 3 datos → NO confirma', () => {
  const out = run({
    previos: { nombre: 'Ale', problema: 'baño tapado', zona: 'Centro' },
    llm: { respuesta: 'ok', datos: {} },
    userMsg: 'no, todavía no',
  });
  assert.equal(out[0].json.datos.confirmado, false);
  assert.equal(out[0].json.lead_completo, false);
});

test('falta zona → lead_completo false aunque confirme', () => {
  const out = run({
    previos: { nombre: 'Ale', problema: 'baño tapado' },
    llm: { respuesta: 'ok', datos: { confirmado: true } },
    userMsg: 'dale',
  });
  assert.equal(out[0].json.lead_completo, false);
});

test('precio_estimado: "$1.500 a $2.800 UYU" → "$1.500–$2.800"', () => {
  const out = run({
    llm: { respuesta: 'ok', datos: { nombre: 'A', problema: 'p', zona: 'z' }, precio_estimado: '$1.500 a $2.800 UYU' },
  });
  assert.equal(out[0].json.precio_estimado, '$1.500–$2.800');
});

test('respuesta vacía → fallback', () => {
  const out = run({ llm: { respuesta: '', datos: {} } });
  assert.equal(out[0].json.respuesta, 'Perdón, ¿me lo repetís?');
});
