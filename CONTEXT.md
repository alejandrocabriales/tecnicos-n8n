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
El hilo de WhatsApp entre un Cliente final y el asistente de un Cliente. Tiene un
`estado` que avanza (inicio → nombre → problema → detalle → zona → confirmado).
Tabla `conversaciones`.

### Asistente
El bot automático que responde por el Cliente (técnico) cuando está en obra.
Un workflow de n8n por Cliente.

### Servicio
Una entrada del catálogo de un Cliente (qué hace + precio). Se vectoriza para RAG.
Tabla `servicios`.

## Decisiones de lenguaje fijadas

- **Base de datos = Neon** (PostgreSQL + pgvector). Las menciones a "Supabase" en
  plan.md son un alias viejo no actualizado; significan Neon.
- El trabajo se versiona en este repo, no en `~/asistente-tecnico` (ese path de
  plan.md se ignora).
