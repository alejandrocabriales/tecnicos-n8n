# CONTEXT — Asistente WhatsApp para Técnicos Independientes

Glosario del dominio. Solo lenguaje, sin detalles de implementación.

## Términos

### Cliente (técnico)
El profesional independiente (plomero, electricista, gasista, sanitarista) que
**contrata y paga** el servicio. En la base de datos es la tabla `clientes`.
Sinónimo: "técnico". El primer Cliente es Juan.

### Cliente final
La persona que le escribe por WhatsApp al Cliente buscando un servicio. **No paga
nada** y solo ve WhatsApp. Genera un Lead. Nunca llamar a esto "cliente" a secas
— siempre "cliente final" o "usuario".

### Lead
Una solicitud entrante de un Cliente final, ya con datos suficientes
(nombre + problema + zona). El asistente lo arma durante la conversación y se lo
notifica al Cliente (técnico). Tabla `leads`.

### Conversación
El hilo de WhatsApp entre un Cliente final y el asistente de un Cliente. El **LLM**
maneja el avance de la conversación, no una máquina de estados en n8n; el campo
`estado` quedó informativo (ADR 0001). Tabla `conversaciones`.

### Asistente
El bot automático que responde por el Cliente (técnico) cuando está en obra.
Un solo workflow maestro **multi-tenant** de n8n atiende a todos los Clientes;
identifica de quién es la conversación por el `whatsapp_number_id` (ADR 0003).

### Servicio
Una entrada del catálogo de un Cliente (qué hace + precio). Se **inyecta como texto**
en el prompt del Asistente; no se vectoriza (sin RAG vectorial, ADR 0002).
Tabla `servicios` (columna `embedding` queda NULL).

### Alta
La creación de la ficha de un Cliente (técnico): datos + catálogo de servicios.
Ocurre en `/alta`. Deja la ficha **sin número de WhatsApp** (placeholder
`PENDIENTE-…`). No conecta nada todavía — solo registra al técnico.

### Conexión
El paso donde el Cliente (técnico) **vincula su número de WhatsApp** vía Embedded
Signup (popup de Meta), en `/conectar`. **Completa** una ficha que ya existe por el
Alta: le escribe `phone_number_id`, `waba_id` y `whatsapp_token`. No crea técnicos.
Sinónimo a evitar: "alta de WhatsApp" (se confunde con el Alta).

## Decisiones de lenguaje fijadas

- **Base de datos = Neon** (PostgreSQL + pgvector). Las menciones a "Supabase" en
  plan.md son un alias viejo no actualizado; significan Neon.
- El trabajo se versiona en este repo, no en `~/asistente-tecnico` (ese path de
  plan.md se ignora).
