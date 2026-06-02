import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runNode } from './harness.mjs';

const NODE = 'Armar body LLM';

function run({ cliente, userMsg = 'hola', previos = {}, catalogo = [] }) {
  return runNode(NODE, {
    input: { json: {} },
    nodes: {
      'Buscar cliente': { json: cliente },
      'Extraer mensaje': { json: { text: userMsg } },
      'Leer/crear conversación': { json: { datos: previos } },
      'Leer catálogo': catalogo.map((c) => ({ json: c })),
    },
  });
}

const clienteBase = { nombre: 'Juan', oficio: 'plomero', zona: 'Montevideo' };

test('arma el body para OpenRouter con system + user', () => {
  const out = run({ cliente: clienteBase, userMsg: 'tengo una pérdida' });
  const body = out[0].json;
  assert.equal(body.model, 'openai/gpt-4o-mini');
  assert.deepEqual(body.response_format, { type: 'json_object' });
  assert.equal(body.messages[0].role, 'system');
  assert.equal(body.messages[1].role, 'user');
  assert.equal(body.messages[1].content, 'tengo una pérdida');
});

test('renderiza el catálogo en el system prompt', () => {
  const out = run({
    cliente: clienteBase,
    catalogo: [{ contenido: 'Destapación de baño', metadata: { precio_min: 1500, precio_max: 2800 } }],
  });
  const sys = out[0].json.messages[0].content;
  assert.match(sys, /Destapación de baño: \$1500–\$2800 UYU/);
});

test('horario e instrucciones_extra solo aparecen si están cargados', () => {
  const sin = run({ cliente: clienteBase })[0].json;
  assert.doesNotMatch(sin.messages[0].content, /Horario de trabajo/);
  assert.doesNotMatch(sin.messages[0].content, /Indicaciones especiales/);

  const con = run({
    cliente: { ...clienteBase, horario: '8 a 18hs', instrucciones_extra: 'matriculado, da garantía' },
  })[0].json;
  assert.match(con.messages[0].content, /Horario de trabajo de Juan: 8 a 18hs/);
  assert.match(con.messages[0].content, /matriculado, da garantía/);
});
