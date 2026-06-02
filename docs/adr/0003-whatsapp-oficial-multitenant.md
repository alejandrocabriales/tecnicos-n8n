# 0003 — WhatsApp oficial (Meta) multi-cliente con un solo flujo maestro

- **Estado:** Aceptada
- **Fecha:** 2026-06-01

## Contexto

Hay que conectar el WhatsApp de cada técnico (Cliente). Se evaluaron dos transportes:

- **API oficial de Meta (Cloud API).** Estable, no se banea, gratis hasta 1000 conv/mes.
  Onboarding con fricción salvo que se use **Embedded Signup** (el técnico hace clic en
  un popup de Facebook, sin cuenta de desarrollador ni config técnica).
- **APIs por sesión/QR (Evolution API, Z-API, Baileys).** Onboarding trivial (escanear
  QR con el número actual), pero **violan los ToS de WhatsApp** → riesgo real de **ban
  del número del técnico** (pierde su WhatsApp de trabajo). Inaceptable para los clientes.

`plan.md` proponía "un workflow n8n por cliente". Lo que se construyó es distinto y mejor:
un **único workflow maestro** que identifica al técnico por el `whatsapp_number_id` que
recibió el mensaje y carga sus datos desde la base.

## Decisión

1. **Transporte: API oficial de Meta Cloud API.** Onboarding vía **Embedded Signup** (a
   construir en el portal, Fase 3). Se descarta QR/sesión por el riesgo de ban.
2. **Un solo flujo maestro multi-cliente**, no uno por cliente. El técnico se resuelve en
   runtime por `whatsapp_number_id` (lookup en tabla `clientes`).
3. **`phone_number_id` dinámico**: cada respuesta sale DESDE el número que recibió el
   mensaje (no un número fijo de `.env`).
4. **Token por cliente con fallback**: el envío usa `clientes.whatsapp_token` si existe,
   sino cae a `$env.WHATSAPP_TOKEN` (token de System User compartido). Permite tanto un
   token de partner único como tokens por WABA.

## Consecuencias

**A favor:**
- Cero riesgo de ban; durable para escalar a 30+ clientes.
- Un solo flujo que mantener (no 30). Onboarding = alta en DB + carga de catálogo.
- El trabajo de Fase 1 NO se tira: solo cambian el webhook de entrada y los nodos de
  envío (la "cañería"); la lógica (lookup, estado, LLM, lead, confirmación) queda igual.

**En contra / pendiente:**
- **Embedded Signup** requiere un portal web + revisión de la app en Meta (permisos
  whatsapp_business_management y _messaging) → es trabajo de Fase 3 y necesita producción.
  No se puede testear localmente con el número de prueba (que es uno solo).
- Hay que guardar por cliente: `whatsapp_number_id` (ya), `whatsapp_token`, `waba_id`.

Supersede el "un workflow por cliente" de `plan.md`. Mantiene vigentes
[[0001-llm-maneja-estado-conversacion]] y [[0002-catalogo-en-prompt-no-rag-vectorial]].
