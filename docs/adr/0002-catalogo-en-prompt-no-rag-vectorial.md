# 0002 — Catálogo de precios inyectado en el prompt, no RAG vectorial

- **Estado:** Aceptada
- **Fecha:** 2026-06-01

## Contexto

El asistente tiene que estimar un precio para mostrarlo en la confirmación al Cliente
final. `plan.md` proponía un RAG vectorial (pgvector + embeddings de OpenAI) sobre la
tabla `servicios` para esto.

Al traer el catálogo de referencia real (`data_sanitaria_montevideo.md`) resultó ser
chico: **18 servicios** con rango de precio min/max. Además el LLM corre por
**OpenRouter**, que no sirve embeddings de forma confiable (ver
[[plan-asistente-tecnicos]]).

## Decisión

Para estimar precios **no se usa RAG vectorial**. El catálogo de servicios se carga en
la tabla `servicios` (sin embeddings) y se **inyecta como texto en el prompt** del LLM.
El LLM lee el catálogo + el problema del Cliente final y devuelve un `precio_estimado`.

El catálogo se guarda por `cliente_id`, así cada sanitario edita sus propios precios por
SQL. Arranca con la data de referencia de mercado y se calibra por cliente.

## Consecuencias

**A favor:**
- Mucho más simple que embeddings + índice + búsqueda por similitud (importa: equipo junior).
- No depende de embeddings (que OpenRouter no da bien).
- Actualizar precios = editar filas en `servicios`, no re-embedear.
- A 18 ítems, meter todo el catálogo en el prompt es barato (centavos) y más preciso que
  recuperar top-k vectorial.

**En contra / a mitigar:**
- No escala a catálogos enormes (cientos de ítems) — ahí el prompt se vuelve caro/largo.
  Si algún cliente futuro tiene un catálogo así, se reevalúa volver al RAG vectorial
  (la columna `embedding` y el índice ivfflat ya existen, quedan latentes).
- El precio es orientativo, lo calcula el LLM → no es un cálculo determinista. Aceptable:
  es un "precio estimado" para el lead, no una factura.

La columna `servicios.embedding` y el índice ivfflat se mantienen pero quedan sin uso por
ahora. ADR [[0001-llm-maneja-estado-conversacion]] sigue vigente.
