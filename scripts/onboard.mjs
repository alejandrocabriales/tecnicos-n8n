#!/usr/bin/env node
// Motor de onboarding: crea un plomero (cliente) + su catálogo a partir de un JSON.
// El catálogo se pasa como texto libre (catalogo_texto) y un LLM lo estructura.
//
// Uso:  node scripts/onboard.mjs scripts/nuevo-cliente.example.json
//
// Requiere en .env: DATABASE_URL, OPENROUTER_API_KEY, AI_BASE_URL
// Usa psql (ya instalado) para escribir en Neon.

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// --- cargar .env (simple) ---
const env = {};
for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const DATABASE_URL = env.DATABASE_URL;
const OPENROUTER_API_KEY = env.OPENROUTER_API_KEY;
const BASE_URL = env.AI_BASE_URL || "https://openrouter.ai/api/v1";

// --- leer datos del plomero ---
const file = process.argv[2] || "scripts/nuevo-cliente.example.json";
const c = JSON.parse(readFileSync(file, "utf8"));
for (const req of ["nombre", "negocio", "whatsapp_number_id", "catalogo_texto"]) {
  if (!c[req]) { console.error(`Falta el campo obligatorio: ${req}`); process.exit(1); }
}

// --- 1) estructurar el catálogo con el LLM ---
const sys = `Sos un asistente que ESTRUCTURA el catálogo de servicios de un técnico a partir de lo que escribe en lenguaje natural.
Devolvés SOLO un objeto JSON con la clave "servicios" = array. Cada item:
- contenido: nombre claro del servicio (string)
- categoria: una de "diagnóstico","destapación","reparación","instalación","urgencia","certificación" u "otro"
- precio_min: número (pesos uruguayos)
- precio_max: número (igual a precio_min si dio un solo precio)
- requiere_matriculado: booleano (true para calefón a gas, tanques, bombas, saneamiento)
- nota: string corta o ""
Si da un rango usá min y max; si da un solo precio min=max. NO inventes servicios. Interpretá montos informales (ej "1.5k"=1500).`;

console.log(`\n→ Estructurando catálogo de ${c.nombre} con el LLM...`);
const resp = await fetch(`${BASE_URL}/chat/completions`, {
  method: "POST",
  headers: { Authorization: `Bearer ${OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "openai/gpt-4o-mini",
    response_format: { type: "json_object" },
    messages: [{ role: "system", content: sys }, { role: "user", content: c.catalogo_texto }],
  }),
});
const data = await resp.json();
const servicios = JSON.parse(data.choices[0].message.content).servicios || [];
if (servicios.length === 0) { console.error("El LLM no devolvió servicios. Revisá el catalogo_texto."); process.exit(1); }
console.log(`  ✓ ${servicios.length} servicios estructurados.`);

// --- 2) armar el SQL (cliente + catálogo en una sola transacción) ---
const q = (s) => `$$${String(s ?? "")}$$`;       // dollar-quoting para texto
const valores = servicios.map((s) => {
  const meta = JSON.stringify({
    categoria: s.categoria, precio_min: s.precio_min, precio_max: s.precio_max,
    requiere_matriculado: !!s.requiere_matriculado, nota: s.nota || "",
  });
  return `(${q(s.contenido)}, ${q(meta)}::jsonb)`;
}).join(",\n  ");

const sql = `
WITH nuevo AS (
  INSERT INTO clientes (nombre, negocio, telefono, whatsapp_number_id, oficio, zona, horario, instrucciones_extra, activo)
  VALUES (${q(c.nombre)}, ${q(c.negocio)}, ${q(c.telefono)}, ${q(c.whatsapp_number_id)}, ${q(c.oficio)}, ${q(c.zona)}, ${q(c.horario)}, ${q(c.instrucciones_extra)}, true)
  RETURNING id
)
INSERT INTO servicios (cliente_id, contenido, metadata)
SELECT nuevo.id, v.contenido, v.metadata
FROM nuevo, (VALUES
  ${valores}
) AS v(contenido, metadata);
`;

// --- 3) ejecutar en Neon vía psql ---
console.log(`→ Creando cliente "${c.nombre}" + ${servicios.length} servicios en Neon...`);
try {
  execFileSync("psql", [DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-c", sql], { stdio: "inherit" });
  console.log(`\n✅ LISTO. Plomero "${c.nombre}" onboardeado con ${servicios.length} servicios.`);
  console.log("   Catálogo cargado:");
  for (const s of servicios) console.log(`     - ${s.contenido}: $${s.precio_min}-$${s.precio_max}`);
} catch (e) {
  console.error("\n❌ Error al insertar en la base. Revisá el mensaje de psql de arriba.");
  process.exit(1);
}
