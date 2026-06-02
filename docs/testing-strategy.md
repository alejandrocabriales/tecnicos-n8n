# Estrategia de testing

Cómo probamos los workflows de n8n sin depender de la interfaz visual, acercándolo
a estándares de desarrollo de software (CI, regresión, mocks).

## Principio

El workflow de n8n vive como **JSON versionado en el repo** (`workflows/`). La lógica
de negocio está en los **Code nodes** (`jsCode`). Testeamos ese artefacto, no una copia.

## Capas

### L1 — Unit de lógica (HECHO) ✅

Tests del `jsCode` de cada Code node **tal cual vive en el workflow JSON**.

- `test/harness.mjs` lee el JSON, saca el `jsCode` de un nodo por nombre y lo corre
  en una función con `$input` / `$()` / `$env` mockeados.
- **Cero drift:** se testea el código que se deploya, no una copia en otro archivo.
- Runner: `node --test` (nativo, sin dependencias). Corre en CI en cada PR.
- Cubre como regresión los bugs históricos: merge de `datos` null (BUG#1b), loop de
  `confirmado`, normalización de `urgencia`, limpieza de `precio_estimado`, sentinel
  de mensajes no-texto.
- **Límite:** solo prueba lógica determinista de nodos aislados. NO atrapa bugs de
  *cableado* (un nodo desconectado, una credencial mal, el bug del `=` en la
  verificación de Meta) ni la calidad del LLM.

### L2 — Error Workflow global (PRÓXIMO, barato, alto valor)

Un workflow de n8n con **Error Trigger** que se dispara cuando CUALQUIER ejecución
falla en producción y avisa (WhatsApp/Telegram/email) con el detalle.

- Red de seguridad mínima: hoy si el bot revienta no nos enteramos.
- Reusa el envío de WhatsApp que ya está cableado.
- No es testing, es **observabilidad** — pero es lo más barato antes de ir a Live.

### L3 — Smoke end-to-end en CI (atrapa bugs de cableado)

Mandar un payload Meta falso al **webhook de una instancia de staging** y assertar la
respuesta esperada (estilo Replay/Test Runner o un script `curl`/node en CI).

- Atrapa exactamente lo que L1 no ve: el bug del `=` rompió la verificación de Meta y
  ningún unit test lo hubiera detectado, porque era cableado, no lógica.
- **Requiere una instancia staging** separada de prod (hoy deployamos directo a prod).

### L4 — Eval de calidad del LLM (no determinista)

Scorear las salidas del LLM contra un **ground-truth**.

- Ya tenemos el dataset: `libs/data-set.ts` (conversaciones de oro).
- Opciones: la *Evaluation Feature* nativa de n8n para flujos de IA, o un script que
  corra el prompt sobre los casos y compare.
- Ataca el pendiente conocido de "respuestas algo malas / precio_estimado null".
- **Cuesta llamadas a la API** (OpenRouter/OpenAI) → correr on-demand, no en cada PR.

## Descartado (y por qué)

| Estrategia | Por qué no |
|---|---|
| **Data Pinning** | Mocking nativo pero **solo en el editor**, no corre headless en CI. Útil como hábito de dev manual. |
| **Fixture inyectado (If `$env`=test)** | **Contamina el workflow de prod** con ramas de test. L1 lo evita. |
| **n8n-tdd-framework (pvdyck)** | Dependencia de terceros para la parte determinista que L1 ya hace con cero deps. Revisar solo si crecemos mucho. |
| **Postman / Newman** | Black-box del webhook; un `curl`/script hace lo mismo sin sumar herramienta (ver L3). |
| **k6 (load testing)** | Prematuro con 1-2 clientes. Reconsiderar en Fase 4 (escala). |

## Resumen

| Objetivo | Capa |
|---|---|
| Lógica determinista, rápido, en cada PR | **L1** (hecho) |
| Enterarse si prod falla | **L2** |
| Atrapar bugs de cableado end-to-end | **L3** (necesita staging) |
| Calidad del LLM | **L4** (on-demand, cuesta API) |
