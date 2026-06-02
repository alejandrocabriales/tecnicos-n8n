# Plan: Asistente WhatsApp para Técnicos Independientes
> Versión 1.2 — Para ejecutar con Claude Code, paso a paso

---

## 🎯 Qué estamos construyendo

Un asistente que responde automáticamente los WhatsApps de técnicos (plomeros, electricistas, sanitaristas, etc.) cuando están en obra. El cliente final solo ve WhatsApp. El técnico recibe un resumen organizado del lead.

**Hoy:** 1 cliente (Juan)  
**Meta:** 10 clientes en 60 días, escalable a 30+

---

## 🏗️ Arquitectura (leer antes de ejecutar)

```
Cliente final
     │
     │ WhatsApp
     ▼
WhatsApp Cloud API (Meta — gratis hasta 1000 conv/mes)
     │
     │ webhook
     ▼
n8n self-hosted (VPS — €3.79/mes Hetzner CAX11)
     │
     ├── LLM (OpenAI GPT-4o-mini — ~$0.01 por conversación)
     ├── RAG (Neon pgvector — gratis tier)
     └── Base de datos clientes (Neon PostgreSQL — gratis tier)
     │
     │ WhatsApp Cloud API
     ▼
Técnico recibe resumen del lead
```

**Decisión de escala:** Un workflow n8n por cliente, construidos desde un template.  
Onboarding cliente nuevo = clonar template + cargar sus datos = 2 horas.

---

## 📦 Stack tecnológico

| Componente | Herramienta | Costo |
|---|---|---|
| Servidor | Hetzner CAX11 (2vCPU ARM, 4GB RAM) | €3.79/mes |
| Automatización | n8n self-hosted (Docker) | Gratis |
| WhatsApp | Meta Cloud API | Gratis hasta 1000 conv/mes |
| LLM | OpenAI GPT-4o-mini | ~$0.01/conv |
| Vector DB / RAG | **Neon pgvector** | **Gratis tier** |
| Base de datos | **Neon PostgreSQL** | **Gratis tier** |
| SSL | Let's Encrypt | Gratis |
| Dominio | .com.uy | ~$10/año |

**Costo total infraestructura:** ~$5/mes para 10 clientes

> ⚠️ **Nota sobre el servidor:** Si querés $0 en servidor, Oracle Cloud Free Tier da
> 4 cores ARM + 24GB RAM gratis para siempre. La contra: difícil de provisionar
> (dicen "out of capacity" con frecuencia). Intentarlo vale, pero no contés con él
> para arrancar. Si no lo lográs en 48hs, usá Hetzner CAX11.

> **Neon free tier incluye:** 100 proyectos, 0.5GB storage, pgvector habilitado.
> Para 10-30 clientes con catálogos de servicios pequeños es más que suficiente.

---

## 🗺️ Fases del plan

```
FASE -1 → FASE 0  → FASE 1 → FASE 2 → FASE 3 → FASE 4
Local      Migrar    Template  Juan      Onboard   10 clientes
ngrok      al VPS    workflow  real      sistema   escala
(1 día)    (1 día)   (5 días)  (2 días)  (3 días)  (30 días)
```

> 🔑 **Regla del plan:** No se paga nada hasta terminar la Fase -1 completa.
> Todo se desarrolla local. Solo se migra cuando el sistema funciona end-to-end.

---

## FASE -1 — Desarrollo local con ngrok
> Objetivo: n8n corriendo en tu computadora, WhatsApp conectado via ngrok, sistema funcionando sin gastar un peso

### Paso -1.1 — Instalar n8n local con Docker

**Requisito previo:** tener Docker Desktop instalado ([docker.com/products/docker-desktop](https://docker.com/products/docker-desktop))

**Qué hacer:**
```bash
# Crear carpeta de trabajo
mkdir -p ~/asistente-tecnico && cd ~/asistente-tecnico

# Crear docker-compose.yml para desarrollo local
cat > docker-compose.yml << 'EOF'
version: '3.8'
services:
  n8n:
    image: n8nio/n8n:latest
    restart: unless-stopped
    ports:
      - "5678:5678"
    environment:
      - N8N_PORT=5678
      - N8N_PROTOCOL=http
      - NODE_ENV=development
      - GENERIC_TIMEZONE=America/Montevideo
      - N8N_SECURE_COOKIE=false
    volumes:
      - n8n_data:/home/node/.n8n
      - ./workflows:/home/node/.n8n/workflows
volumes:
  n8n_data:
EOF

docker-compose up -d
```

**Verificación exitosa:** abrir `http://localhost:5678` → carga n8n
Crear cuenta de admin cuando lo pide por primera vez.

---

### Paso -1.2 — Instalar y configurar ngrok

**Qué hacer:**
1. Crear cuenta gratis en [ngrok.com](https://ngrok.com)
2. Descargar e instalar ngrok
3. Autenticar:
```bash
ngrok config add-authtoken TU_TOKEN_DE_NGROK
```
4. Exponer n8n:
```bash
ngrok http 5678
```
5. Copiar la URL que aparece, tipo: `https://abc123.ngrok-free.app`

> ⚠️ **Importante:** esta URL cambia cada vez que reiniciás ngrok (plan gratis).
> Durante desarrollo está bien — solo necesitás actualizarla en Meta cuando cambia.

**Verificación exitosa:** entrar a `https://abc123.ngrok-free.app` desde el celular y ver n8n

---

### Paso -1.3 — Configurar WhatsApp Cloud API (Meta)

**Qué hacer:**
1. Ir a [developers.facebook.com](https://developers.facebook.com)
2. Crear app → tipo **Business**
3. Agregar producto **WhatsApp**
4. En **API Setup** → copiar:
   - `WHATSAPP_TOKEN` (token temporal, dura 24hs — en producción usarás token permanente)
   - `PHONE_NUMBER_ID`
5. En **Webhooks** → configurar:
   - URL: `https://TU_URL.ngrok-free.app/webhook/whatsapp`
   - Verify token: cualquier string, ej: `mi_token_secreto_123`
   - Suscribir a: `messages`

**Crear archivo `.env` en la carpeta del proyecto:**
```bash
cat > .env << 'EOF'
# WhatsApp
WHATSAPP_TOKEN=
PHONE_NUMBER_ID=
VERIFY_TOKEN=mi_token_secreto_123

# OpenAI
OPENAI_API_KEY=

# Neon (ya es cloud, no cambia al migrar)
DATABASE_URL=postgresql://...@...neon.tech/asistente-tecnico?sslmode=require

# Entorno
AMBIENTE=desarrollo
EOF
```

**Verificación exitosa:** Meta muestra "webhook verificado" en verde

---

### Paso -1.4 — Configurar Neon (solo una vez, no cambia al migrar)

**Qué hacer:**
1. Crear cuenta en [neon.tech](https://neon.tech)
2. Crear proyecto `asistente-tecnico`
3. Abrir el SQL Editor y ejecutar:

```sql
-- Habilitar vector
CREATE EXTENSION IF NOT EXISTS vector;

-- Clientes (técnicos que contratan el servicio)
CREATE TABLE clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  negocio TEXT NOT NULL,
  telefono TEXT,
  whatsapp_number_id TEXT NOT NULL UNIQUE,
  oficio TEXT,
  zona TEXT,
  horario TEXT,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Conversaciones activas
CREATE TABLE conversaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID REFERENCES clientes(id),
  telefono_usuario TEXT NOT NULL,
  estado TEXT DEFAULT 'inicio',
  datos JSONB DEFAULT '{}',
  ultima_actividad TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(cliente_id, telefono_usuario)
);

-- Leads recibidos
CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID REFERENCES clientes(id),
  nombre_contacto TEXT,
  telefono_contacto TEXT,
  problema TEXT,
  zona TEXT,
  urgencia TEXT DEFAULT 'normal',
  estado TEXT DEFAULT 'nuevo',
  datos_completos JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Catálogo de servicios por cliente (RAG)
CREATE TABLE servicios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID REFERENCES clientes(id),
  contenido TEXT NOT NULL,
  embedding VECTOR(1536),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índice para búsqueda vectorial rápida
CREATE INDEX ON servicios USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 10);
```

4. Copiar el `DATABASE_URL` al `.env`

**Verificación exitosa:** tablas creadas, extensión vector activa

---

### Paso -1.5 — Primer mensaje de prueba end-to-end

**Qué hacer:**
1. Asegurarse que ngrok está corriendo
2. Mandar un mensaje al número de WhatsApp de prueba de Meta
3. Verificar que llega al webhook de n8n
4. n8n lo procesa y responde

**Verificación exitosa:** mandás "Hola" → recibís respuesta automática en WhatsApp

---

### ✅ Fin de Fase -1 — Checklist

- [ ] n8n corre en `localhost:5678`
- [ ] ngrok expone n8n al exterior
- [ ] WhatsApp Cloud API conectado y verificado
- [ ] Neon con todas las tablas creadas
- [ ] Mensaje de prueba recibido y respondido

**Cuando este checklist está completo → pasar a Fase 1 (construir el workflow)**
**El servidor se compra recién cuando la Fase 2 esté lista (Juan funcionando)**

---

## FASE 0 — Migración al servidor (solo cuando todo funciona)
> Objetivo: mover lo que ya funciona local al VPS. Sin cambios en la lógica.

### Lo que cambia al migrar

| Elemento | Desarrollo (Fase -1) | Producción (Fase 0) |
|---|---|---|
| n8n | `localhost:5678` | VPS Hetzner CAX11 |
| URL webhook | `xxx.ngrok-free.app` | `tudominio.com.uy` |
| SSL | ngrok lo maneja | Let's Encrypt |
| Neon | **igual, no cambia** | **igual, no cambia** |
| WhatsApp API | **igual, no cambia** | **igual, no cambia** |
| Workflows n8n | Exportar como JSON | Importar en el VPS |

### Paso 0.1 — Crear VPS Hetzner CAX11

Solo ejecutar cuando Fase -1 y Fase 1 estén completas.

1. Crear cuenta en [hetzner.com](https://hetzner.com)
2. Crear servidor:
   - Tipo: **CAX11** (ARM, 2vCPU, 4GB RAM) — €3.79/mes
   - OS: Ubuntu 22.04
   - Región: Falkenstein o Helsinki (más cerca de Uruguay en latencia)
3. Guardar IP pública

### Paso 0.2 — Instalar n8n en el VPS

```bash
# SSH al servidor
ssh root@IP_DEL_SERVIDOR

# Instalar Docker
apt update && apt upgrade -y
apt install -y docker.io docker-compose nginx certbot python3-certbot-nginx

# Copiar docker-compose.yml (mismo que local pero con variables de producción)
mkdir -p /opt/n8n && cd /opt/n8n

cat > docker-compose.yml << 'EOF'
version: '3.8'
services:
  n8n:
    image: n8nio/n8n:latest
    restart: always
    ports:
      - "5678:5678"
    environment:
      - N8N_HOST=${DOMAIN}
      - N8N_PORT=5678
      - N8N_PROTOCOL=https
      - WEBHOOK_URL=https://${DOMAIN}/
      - GENERIC_TIMEZONE=America/Montevideo
      - NODE_ENV=production
    volumes:
      - n8n_data:/home/node/.n8n
volumes:
  n8n_data:
EOF

docker-compose up -d
```

### Paso 0.3 — Dominio + SSL

```bash
# Configurar nginx
cat > /etc/nginx/sites-available/n8n << 'EOF'
server {
    server_name tudominio.com.uy;
    location / {
        proxy_pass http://localhost:5678;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

ln -s /etc/nginx/sites-available/n8n /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d tudominio.com.uy
```

### Paso 0.4 — Migrar workflows

1. En n8n local → exportar cada workflow como JSON
2. En n8n del VPS → importar los JSON
3. Actualizar URL del webhook en Meta: cambiar ngrok → tudominio.com.uy
4. Activar workflows

**Verificación exitosa:** mandar mensaje → responde desde el servidor, no desde tu computadora

---

## FASE 1 — Template del workflow
> Objetivo: un workflow n8n funcional que maneje toda la conversación

### Paso 1.1 — Workflow: recibir y verificar mensaje

**Crear en n8n:**

```
[Webhook trigger] → [Verificar token Meta] → [Extraer mensaje] → [Router]
```

**Nodo Webhook:**
- Method: POST
- Path: whatsapp
- Responder inmediatamente con `200 OK` (Meta requiere respuesta en <3 seg)

**Nodo Code (extraer mensaje):**
```javascript
const body = $input.first().json;

// Verificación webhook Meta (GET request)
if ($input.first().json.hub) {
  return [{
    json: {
      tipo: 'verificacion',
      challenge: body['hub.challenge']
    }
  }];
}

// Mensaje entrante
const entry = body.entry?.[0];
const change = entry?.changes?.[0];
const message = change?.value?.messages?.[0];

if (!message) return [{ json: { tipo: 'ignorar' } }];

return [{
  json: {
    tipo: 'mensaje',
    from: message.from,           // número del cliente final
    text: message.text?.body || '',
    timestamp: message.timestamp,
    whatsapp_number_id: change.value.metadata.phone_number_id
  }
}];
```

**Verificación exitosa:** mensaje de prueba llega y se extrae correctamente

---

### Paso 1.2 — Workflow: gestión de estado de conversación

Cada conversación tiene estados. Se guarda en Supabase:

```sql
CREATE TABLE conversaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID REFERENCES clientes(id),
  telefono_usuario TEXT NOT NULL,
  estado TEXT DEFAULT 'inicio',
  datos JSONB DEFAULT '{}',
  ultima_actividad TIMESTAMPTZ DEFAULT NOW()
);
```

**Nodo Code (leer/crear conversación):**
```javascript
// Busca conversación activa o crea una nueva
// Estado: inicio → nombre → problema → detalle → zona → confirmado
const { from, whatsapp_number_id } = $input.first().json;

// Buscar cliente por whatsapp_number_id
// Buscar o crear conversación activa (última actividad < 24hs)
// Retornar estado actual + datos acumulados
```

---

### Paso 1.3 — Workflow: LLM + RAG para responder

**Nodo de RAG (buscar en catálogo del cliente):**
```javascript
// 1. Generar embedding del mensaje del usuario
// 2. Buscar en tabla servicios filtrado por cliente_id
// 3. Retornar los 3 chunks más relevantes
// Esto le da al LLM contexto real del negocio del técnico
```

**Nodo LLM (generar respuesta):**
```
System prompt:
Sos el asistente de {nombre_tecnico}, {oficio} en Montevideo.
{nombre_tecnico} está trabajando ahora y no puede atender el teléfono.
Tu trabajo es atender al cliente, entender qué necesita, y registrar el lead.

Información del negocio:
{contexto_rag}

Estado actual: {estado_conversacion}
Datos recopilados: {datos_acumulados}

Respondé siempre en español rioplatense, tono amable y profesional.
Máximo 2-3 líneas por respuesta.
Al final de cada respuesta incluí en JSON oculto el nuevo estado y datos.
```

---

### Paso 1.4 — Workflow: detectar lead completo y notificar

Cuando el LLM determina que tiene nombre + problema + zona → notificar al técnico:

**Mensaje al técnico:**
```
🔔 Nuevo lead - [HORA]

👤 [Nombre cliente]
📋 [Problema]
📍 [Zona]
📱 [Teléfono]
⚡ Urgencia: [alta/media/baja]

💬 Respondé directo: wa.me/[telefono_cliente]
```

**Verificación exitosa:** conversación completa de 4 pasos, técnico recibe resumen

---

### Paso 1.5 — Workflow completo (mapa visual)

```
Webhook
  │
  ├── GET (verificación Meta) → responder challenge
  │
  └── POST (mensaje)
        │
        ├── Buscar cliente por número
        ├── Leer/crear conversación
        ├── RAG: buscar contexto del negocio
        ├── LLM: generar respuesta
        ├── Actualizar estado conversación
        ├── Enviar respuesta al cliente
        └── Si lead completo → notificar técnico
```

---

## FASE 2 — Onboarding de Juan (primer cliente real)
> Objetivo: Juan funcionando con su número real

### Paso 2.1 — Recopilar datos de Juan

**Formulario a completar con Juan (15 minutos por teléfono):**

```
DATOS BÁSICOS
- Nombre completo:
- Nombre del negocio (si tiene):
- Número de WhatsApp Business:
- Zona(s) donde trabaja:
- Horario aproximado de trabajo:

SERVICIOS Y PRECIOS (esto va al RAG)
- Servicio 1: ___ Precio estimado: ___
- Servicio 2: ___ Precio estimado: ___
- (etc.)

MENSAJE DE BIENVENIDA
- ¿Cómo querés que se presente el asistente?
- ¿Qué garantías/diferenciadores querés mencionar?
- ¿Alguna zona que NO atendés?
```

### Paso 2.2 — Cargar datos al RAG

```javascript
// Script para cargar el catálogo de Juan a Supabase
// Genera embeddings de cada servicio y los guarda

const serviciosJuan = [
  "Reparación de pérdidas de agua: $1500-3500. Incluye diagnóstico y reparación.",
  "Destapación de cañerías: $1200-2500. Servicio de urgencia disponible.",
  // ... etc
];

// Para cada servicio:
// 1. Llamar OpenAI para generar embedding
// 2. Insertar en tabla servicios con cliente_id de Juan
```

### Paso 2.3 — Clonar y configurar workflow

1. Exportar el workflow template de n8n como JSON
2. Cambiar las 5 variables del cliente:
   - `CLIENTE_ID` → ID de Juan en Supabase
   - `WHATSAPP_NUMBER_ID` → número de Juan
   - `NOMBRE_TECNICO` → "Juan García"
   - `OFICIO` → "plomero y gasista matriculado"
   - `ZONA` → "Montevideo y área metropolitana"
3. Importar el workflow nuevo en n8n
4. Activar

**Verificación exitosa:** mandar mensaje al número de Juan y recibir respuesta del asistente

---

## FASE 3 — Sistema de onboarding escalable
> Objetivo: agregar cliente nuevo en menos de 2 horas

### Paso 3.1 — Formulario de onboarding (Tally.so — gratis)

Crear formulario con todos los campos del Paso 2.1.  
Al enviar → webhook a n8n → crea cliente en Supabase automáticamente.

### Paso 3.2 — Script "nuevo cliente" automatizado

```bash
# new_client.sh [cliente_id]
# 1. Lee datos del cliente desde Supabase
# 2. Genera embeddings de sus servicios
# 3. Clona el workflow template en n8n via API
# 4. Configura las variables del nuevo workflow
# 5. Activa el workflow
# 6. Envía mensaje de confirmación al técnico
echo "Cliente configurado en $(date)"
```

### Paso 3.3 — Dashboard básico (n8n + Supabase)

Vista simple para vos (no para el cliente):
- Lista de clientes activos
- Leads recibidos por cliente en las últimas 24hs
- Conversaciones activas ahora

---

## FASE 4 — Escala a 10 clientes
> Objetivo: 10 clientes pagando en 30 días

### Proceso de ventas

**Canal principal:** 1122.com.uy + directorios  
**Mensaje:** ya lo tenés validado  
**Demo:** link del demo existente  
**Llamada:** 15 minutos, guión definido  
**Cierre:** cobrar setup antes de configurar

### Precios

| Plan | Precio | Qué incluye |
|---|---|---|
| Setup | USD 150 pago único | Configuración completa, carga de catálogo |
| Mantenimiento | USD 40/mes | Hosting, actualizaciones, soporte |

**A 10 clientes:** USD 400/mes recurrente + setups ocasionales

### Costos a 10 clientes

| Item | Costo/mes |
|---|---|
| VPS Hetzner CAX11 | €3.79 |
| OpenAI (10 clientes × ~500 conv) | ~$5 |
| Neon PostgreSQL + pgvector | $0 (free tier) |
| Dominio | ~$1 |
| **Total** | **~$10/mes** |

**Margen a 10 clientes:** $400 - $10 = **$390/mes neto**

---

## 📋 Checklist de progreso

### Fase 0 — Infraestructura
- [ ] 0.1 VPS creado y accesible por SSH
- [ ] 0.2 n8n corriendo en Docker
- [ ] 0.3 Dominio + SSL configurado
- [ ] 0.4 WhatsApp Cloud API conectada
- [ ] 0.5 Supabase configurado con tablas

### Fase 1 — Template
- [ ] 1.1 Webhook recibe y parsea mensajes
- [ ] 1.2 Estado de conversación funciona
- [ ] 1.3 LLM + RAG responden correctamente
- [ ] 1.4 Notificación al técnico funciona
- [ ] 1.5 Conversación completa end-to-end

### Fase 2 — Juan
- [ ] 2.1 Datos de Juan recopilados
- [ ] 2.2 Catálogo de Juan cargado en RAG
- [ ] 2.3 Workflow de Juan activo y testeado
- [ ] 2.4 Juan usa el sistema y da feedback

### Fase 3 — Onboarding
- [ ] 3.1 Formulario de onboarding creado
- [ ] 3.2 Script "nuevo cliente" funciona
- [ ] 3.3 Dashboard básico operativo

### Fase 4 — Escala
- [ ] 4.1 Clientes 2-5 onboardeados
- [ ] 4.2 Clientes 6-10 onboardeados
- [ ] 4.3 Facturación mensual recurrente activa

---

## ⚠️ Reglas para Claude Code al ejecutar este plan

1. **Un paso a la vez.** No avanzar al siguiente hasta verificar el actual.
2. **Verificar antes de continuar.** Cada paso tiene un criterio de éxito claro.
3. **Guardar credenciales** en `.env`, nunca en el código.
4. **Si algo falla**, reportar el error exacto y esperar instrucción.
5. **Al terminar cada fase**, hacer un resumen de lo que quedó configurado.
6. **Pensar siempre en el template.** Todo lo que se construye debe ser reutilizable para el cliente #2, #3... #30.