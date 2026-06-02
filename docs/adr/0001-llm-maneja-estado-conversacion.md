# 0001 — El LLM maneja el estado de la conversación

- **Estado:** Aceptada
- **Fecha:** 2026-05-31

## Contexto

El asistente tiene que juntar los datos de un Lead (nombre + problema + zona, y si
puede urgencia + teléfono) charlando por WhatsApp con el Cliente final. Necesita
"acordarse" de en qué punto va cada Conversación.

Había dos formas de manejar ese estado:

- **A — State machine explícito en n8n.** Estados fijos
  (`inicio → nombre → problema → detalle → zona → confirmado`) con nodos IF que
  deciden el próximo paso. La columna `conversaciones.estado` manda; el LLM solo
  redacta texto.
- **B — El LLM maneja el estado.** El LLM lee la charla, decide qué falta y devuelve
  el estado nuevo + los datos extraídos. n8n persiste lo que el LLM dice.

`plan.md` mezclaba las dos (proponía la columna `estado` Y un prompt que pedía al
LLM devolver el estado), así que había que elegir una.

## Decisión

Vamos con **B: el LLM maneja el estado.** n8n no implementa un state machine; solo
guarda en `conversaciones` los datos estructurados que devuelve el LLM y le pasa esos
datos de vuelta como contexto en cada turno.

## Consecuencias

**A favor:**
- Menos nodos y menos cableado frágil en n8n (importa: el equipo es junior).
- Conversación más natural: el Cliente final manda varios datos en un solo mensaje
  fuera de orden ("hola, urgente, se inunda la cocina, soy María del Cerro") y el LLM
  los parsea sin trabarse.
- GPT-4o-mini es barato y fuerte justo en extraer datos de texto libre.

**En contra / a mitigar:**
- Dependemos de que el LLM devuelva JSON bien formado → se exige formato estricto
  (JSON mode / structured output) y se valida en n8n antes de guardar.
- El "estado" deja de ser un enum controlado; la lógica de "¿el lead está completo?"
  vive en el prompt, no en código → hay que testearla con conversaciones reales.

La columna `conversaciones.estado` se mantiene pero pasa a ser informativa (lo que el
LLM reporta), no la fuente de verdad del control de flujo.
