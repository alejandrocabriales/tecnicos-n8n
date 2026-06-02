# Security review

Revisión de seguridad del bot WhatsApp + onboarding, cruzada con el código real
(`workflows/`, `deploy/`). Fecha: 2026-06-02. Antes de poner la app en Live.

Hallazgos ordenados por riesgo. Cada uno con remediación concreta.

---

## 🔴 #1 — Webhook de WhatsApp sin verificar la firma de Meta

**Qué pasa.** `workflows/whatsapp-template.json` → nodo `Webhook WhatsApp` procesa
cualquier POST a `https://n8n.tecnicosia.com/webhook/whatsapp` sin validar que venga
realmente de Meta. No hay verificación de `X-Hub-Signature-256`.

**Impacto.** Cualquiera que conozca la URL puede inyectar payloads falsos y:
- disparar llamadas al LLM → **gasto de dinero** (OpenRouter),
- escribir en Neon (conversaciones/leads basura),
- hacer que el sistema **envíe mensajes de WhatsApp** → quema la cuota (250/día sin
  verificación) y puede mandar mensajes a números arbitrarios.

**Remediación.** Meta firma cada webhook con `HMAC-SHA256` sobre el **body crudo**
usando el **App Secret** de la app de Meta, y lo manda en el header
`X-Hub-Signature-256: sha256=<hex>`. Hay que recomputar el HMAC y comparar.

Algoritmo (probado en `security/verify-meta-signature.mjs`, test en
`test/verify-meta-signature.test.mjs`):

```
firma_esperada = "sha256=" + HMAC_SHA256(app_secret, raw_body_bytes).hex()
válido = timingSafeEqual(header, firma_esperada)
```

**Comportamiento del Raw Body en esta versión de n8n (2.22) — VERIFICADO empíricamente:**
al activar **Raw Body** en el webhook:
- `$json.body` **sigue siendo el objeto parseado** → `Extraer mensaje` NO se rompe. ✅
- `$json.headers['x-hub-signature-256']` trae la firma.
- el body crudo aparece como **binario** en `$binary.data` (base64). NO hay `$json.rawBody`.

**Cómo cablearlo en n8n (editar en el editor):**
1. Nodo `Webhook WhatsApp` → Options → activar **Raw Body**. (Seguro: `$json.body`
   queda parseado igual; el raw se agrega aparte como binario.)
2. `META_APP_SECRET` ya está en `deploy/.env` del server (32 hex). ✓
3. Insertar un Code node **"Validar firma"** entre el webhook (rama POST) y `Extraer
   mensaje`, que PASA EL ITEM y agrega un flag:
   ```js
   const crypto = require('crypto'); // requiere NODE_FUNCTION_ALLOW_BUILTIN=crypto en el compose
   const item = $input.first();
   const secret = $env.META_APP_SECRET;
   const sig = (item.json.headers || {})['x-hub-signature-256'] || '';
   let ok = true; // fail-open
   if (secret) {
     const b64 = item.binary?.data?.data;
     if (!b64) { ok = false; }
     else {
       const raw = Buffer.from(b64, 'base64');
       const exp = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
       ok = sig.length === exp.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp));
     }
   }
   return [{ json: { ...item.json, _firma_ok: ok }, binary: item.binary }];
   ```
4. IF `{{ $json._firma_ok }}` → true: seguir a `Extraer mensaje` (lee `$json.body` igual).
   false: responder `200 OK` vacío y cortar (no revelar el motivo).
5. Agregar `NODE_FUNCTION_ALLOW_BUILTIN=crypto` al `deploy/docker-compose.yml` (env de n8n)
   + `docker compose up -d` (sin esto, `require('crypto')` falla en el Code node).
6. **Rollout fail-open:** el código ya deja pasar si `META_APP_SECRET` no está. Para
   probar de verdad, mandar un mensaje real y confirmar que llega; después endurecer.

> Descubierto con un webhook de prueba descartable (Raw Body ON → POST tipo-Meta →
> inspección de la salida). Aprendizaje extra: un nodo webhook importado por CLI necesita
> el campo `webhookId` o no registra la URL de producción (queda en 404 aunque diga "Published").

---

## 🔴 #2 — `/webhook/alta-tecnico` público, sin auth ni rate-limit

**Qué pasa.** `workflows/onboarding-alta-webhook.json` → `Alta tecnico webhook` acepta
cualquier POST a `https://n8n.tecnicosia.com/webhook/alta-tecnico`. Cada POST:
- corre una llamada al LLM (estructurar catálogo) → **costo**,
- inserta un `cliente` + sus `servicios` en Neon.

**Impacto.** Un atacante (o un bot de spam) puede crear clientes ilimitados y disparar
llamadas LLM en loop → **DoS de costo** + base de datos llena de basura.

**Remediación (elegir según fricción aceptable):**
- **Rate-limit** por IP. Caddy `:latest` no trae `rate_limit` (es plugin) → o se usa
  una imagen de Caddy con el plugin, o un límite a nivel del workflow (contar altas por
  IP/ventana en una tabla).
- **Token compartido**: el form HTML manda un header/campo secreto que el workflow
  valida. Sencillo, pero el secreto queda en el HTML público (ofusca, no protege del
  todo). Mejor combinarlo con captcha.
- **CAPTCHA** (hCaptcha/Turnstile) en el form → valida humano antes de aceptar.
- **Validación dura de campos** + límite de longitud de `catalogo_texto` (cap al gasto
  LLM por request) como mínimo inmediato.

---

## 🟠 #3 — SQL armado por concatenación de strings

**Qué pasa.** `workflows/onboarding-alta-webhook.json` → nodo `Armar SQL` construye el
INSERT concatenando, con escapado a mano: `q(s) = "'" + s.replace(/'/g,"''") + "'"`.

**Estado actual.** Mitigado porque Postgres usa `standard_conforming_strings=on` (default
moderno en Neon) → doblar `'` alcanza y `\` no escapa. **Pero es frágil:** depende de esa
config y de que el escapado sea perfecto en todos los campos (incluyendo el catálogo que
estructura el LLM, que es texto no confiable).

**Remediación.** Parametrizar: usar el modo del nodo Postgres con parámetros (`$1,$2,...`)
en vez de interpolar. El INSERT de servicios con `VALUES` dinámico es lo más incómodo de
parametrizar; alternativa: insertar el cliente y los servicios en pasos separados con
parámetros, o pasar los servicios como un único parámetro `jsonb` y expandir con
`jsonb_to_recordset` del lado de SQL.

---

## 🟠 #4 — UI de n8n expuesta a internet

**Qué pasa.** `deploy/Caddyfile` → `handle { reverse_proxy n8n:5678 }` publica el editor
de n8n en `https://n8n.tecnicosia.com/`. El login de owner de n8n protege, pero la
pantalla de login es pública (superficie de brute-force).

**Remediación.**
- Password fuerte + (si está disponible) 2FA en la cuenta owner.
- Restringir el acceso al editor: Caddy `basic_auth` delante de `handle {}` salvo las
  rutas `/webhook*` y `/form*` (que deben quedar públicas), o limitar por IP, o exponer
  el editor solo por VPN/Tailscale y dejar público únicamente el webhook.

---

## 🟠 #5 — Secretos

**Qué pasa.**
- El `verify_token` (`ASSISTENTE_TECNICOS_INDEPENDIENT_2026`) está **commiteado** en
  `workflows/whatsapp-template.json`. El repo es privado, pero es un secreto compartido
  en el historial de git.
- El token de **System User es permanente y de amplio alcance** (control total de la WABA),
  vive en `deploy/.env` del server. Si comprometen el server → control total del WhatsApp
  Business.

**Remediación.**
- Mover el `verify_token` a `$env` (como ya está el resto) y rotarlo.
- Asegurar permisos del `.env` en el server (`chmod 600`), y considerar rotación periódica
  del token de System User. Limitar los permisos del token al mínimo necesario
  (`whatsapp_business_messaging` + `_management`, no más).

---

## 🟡 #6 — Sin límite de tamaño de payload

Los webhooks no limitan el tamaño del body → un POST enorme puede cargar memoria del
contenedor. Mitigar con un límite de tamaño en Caddy (`request_body max_size`).

---

## Plan de remediación (orden recomendado)

1. **#1** firma de Meta — protege el bot en vivo, es la puerta de entrada. (código listo
   y testeado en `security/`; falta cablear en el editor + `META_APP_SECRET`).
2. **#2** rate-limit / captcha en `/alta` — frena el DoS de costo.
3. **#5** rotar `verify_token` a `$env` + `chmod 600` del `.env`.
4. **#3** parametrizar el SQL del alta.
5. **#4** restringir la UI de n8n.
6. **#6** límite de tamaño de body.
