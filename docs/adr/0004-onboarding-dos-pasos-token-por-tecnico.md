# 0004 — Onboarding en dos pasos con token por técnico

- **Estado:** Aceptada
- **Fecha:** 2026-06-15

## Contexto

El alta de un Cliente (técnico) tiene dos partes que ocurren por separado:

- **Alta** (`/alta`): datos del técnico + catálogo de servicios. Ya existe; crea la
  fila en `clientes` sin número de WhatsApp.
- **Conexión** (`/conectar`): el técnico vincula su número vía Embedded Signup (popup
  de Meta). El popup devuelve `code` + `phone_number_id` + `waba_id`. **No existe el
  backend** que cierra esto.

Problema: el `/conectar` no sabe a qué técnico pertenece el número conectado — no viaja
ningún identificador desde el Alta. Y había que decidir si cada técnico envía con su
propio token o con un token de System User compartido.

## Decisión

1. **Onboarding en dos pasos, una sola fila por técnico.** El Alta crea la ficha; la
   Conexión la **completa** (UPDATE), no crea una nueva.
2. **Vínculo por `connect_token`**: el Alta genera un token random de **un solo uso**
   (con vencimiento a 7 días), lo guarda en `clientes`, y la pantalla de "Gracias"
   muestra un botón a `/conectar?t=<token>`. El backend matchea por ese token y lo
   anula tras conectar.
3. **Token por técnico (Embedded Signup como Tech Provider)**: `/webhook/conectar`
   **canjea el `code`** por un token con permiso sobre el WABA del técnico, lo usa para
   suscribir la app y registrar el número, y lo guarda en `clientes.whatsapp_token`. El
   envío del workflow maestro ya usa `clientes.whatsapp_token` con fallback al
   `$env.WHATSAPP_TOKEN` compartido.
4. **Modelo de datos**: se agregan a `clientes` las columnas `connect_token`,
   `connect_token_expira`, `estado_conexion` (`sin_conectar`|`conectado`|`error`) y
   `whatsapp_pin`. `whatsapp_number_id` pasa a permitir NULL (se elimina el placeholder
   `PENDIENTE-…`).

## Considered Options

- **Pasar el `cliente_id` (UUID) directo** en vez de un `connect_token`: descartado por
  ser reusable y permanente — si el link se filtra una vez, queda abierto para siempre.
- **Token compartido de System User para todos** (no canjear el `code`): más simple,
  pero el envío de todos los técnicos depende del sharing global del WABA; si Meta lo
  cambia, se cae todo junto. Se prefiere aislar por técnico.
- **Tabla `onboarding_tokens` aparte**: más escalable de libro (auditoría, varios
  intentos), pero innecesaria para el horizonte de 30+ técnicos. Se difiere; una columna
  alcanza.

## Consecuencias

**A favor:**
- Self-service: cada técnico se conecta solo, sin intervención manual → escala a 30+.
- Idempotente y observable: `estado_conexion` + alerta por Telegram (Error Workflow) dan
  visibilidad de quién quedó colgado sin revisar uno por uno.
- Aislamiento: token y PIN por técnico; si uno se rompe no arrastra a los demás.

**En contra / pendiente:**
- El backend `/webhook/conectar` hay que construirlo (canje + subscribe + register + UPDATE).
- Embedded Signup real necesita la app de Meta en **Live** + **App Review**
  (`whatsapp_business_management`, `whatsapp_messaging`); no se testea local con el número
  de prueba (es uno solo).
- Cambios en `/alta` (front + workflow `onboarding-alta-webhook`): generar y devolver el
  `connect_token`, botón en la pantalla de "Gracias".

Depende de [[0003-whatsapp-oficial-multitenant]] (un solo flujo maestro, `phone_number_id`
dinámico, token por cliente con fallback).
