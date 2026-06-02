// Harness para testear los Code nodes de n8n TAL CUAL viven en el workflow JSON.
// No copia la lógica: la lee del artefacto que se deploya → cero drift.
import { readFileSync } from 'node:fs';

const WF_PATH = new URL('../workflows/whatsapp-template.json', import.meta.url);
const wf = JSON.parse(readFileSync(WF_PATH, 'utf8'));

/** Devuelve el string jsCode de un Code node por su nombre. */
export function getNodeCode(name) {
  const node = wf.nodes.find((n) => n.name === name);
  if (!node) throw new Error(`nodo no encontrado en el workflow: "${name}"`);
  const code = node.parameters?.jsCode;
  if (typeof code !== 'string') throw new Error(`el nodo "${name}" no es un Code node`);
  return code;
}

/**
 * Corre el jsCode de un nodo con los globals de n8n mockeados.
 * Los items respetan la forma de n8n: { json: {...} }.
 *
 * @param {string} name  nombre del Code node
 * @param {object} opts
 * @param {object|object[]} opts.input  item(s) de entrada → $input.first()/.all()
 * @param {Record<string, object|object[]>} opts.nodes  data por nodo → $('Nombre')
 * @param {Record<string,string>} opts.env  variables → $env
 * @returns la salida del nodo (array de items)
 */
export function runNode(name, { input = [], nodes = {}, env = {} } = {}) {
  const code = getNodeCode(name);

  const inItems = Array.isArray(input) ? input : [input];
  const $input = {
    first: () => inItems[0],
    all: () => inItems,
    last: () => inItems[inItems.length - 1],
  };

  const $ = (nodeName) => {
    if (!(nodeName in nodes)) {
      throw new Error(`falta mock para $('${nodeName}') en este test`);
    }
    const entry = nodes[nodeName];
    const arr = Array.isArray(entry) ? entry : [entry];
    return {
      first: () => arr[0],
      all: () => arr,
      last: () => arr[arr.length - 1],
      item: arr[0],
    };
  };

  // n8n envuelve el jsCode en una función → 'return' top-level es válido.
  const fn = new Function('$input', '$', '$env', '$json', code);
  return fn($input, $, env, inItems[0]?.json);
}
