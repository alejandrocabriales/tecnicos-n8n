# Data de referencia — Servicios de Sanitaria / Plomería en Montevideo (2026)

> **Propósito:** datos iniciales para alimentar el modelo de presupuestos antes de contar con datos reales de clientes.
> **Moneda:** Pesos uruguayos (UYU).
> **Naturaleza de los datos:** valores orientativos de referencia de mercado, relevados de fuentes públicas. NO son un tarifario oficial. Reemplazar por datos reales a medida que se obtengan presupuestos efectivos.
> **Fecha de referencia:** marzo 2026.

---

## 1. Tarifas de mano de obra por hora

| Zona | Tarifa por hora (UYU) |
|---|---|
| Montevideo | 350 – 450 |
| Canelones / Maldonado | 300 – 400 |
| Interior (Salto, Paysandú, etc.) | 250 – 350 |

**Notas:**
- Rango general de mercado: desde $300/hora (reparaciones simples) hasta $1.500 por instalaciones grandes (ej. termotanque).
- Montevideo es ~10–20% más caro que el interior por demanda.
- Recargo por urgencia / fuera de horario: **20% a 30%**.

---

## 2. Catálogo de servicios — precios por tarea (solo mano de obra)

> No incluyen el costo del artefacto ni de los materiales, salvo indicación contraria.

| Servicio | Categoría | Precio min (UYU) | Precio max (UYU) | Requiere matriculado | Notas |
|---|---|---|---|---|---|
| Visita de control / diagnóstico | diagnóstico | 400 | 500 | No | Incluye evaluación y presupuesto. No incluye reparación. |
| Destapación simple | destapación | 1.000 | 2.000 | No | Mano de obra + herramientas básicas. |
| Destapación urgente (24h) | urgencia | 1.500 | 2.800 | No | Servicio 24h. Varía según complejidad. |
| Cambio de grifería (por unidad) | reparación | 700 | 1.200 | No | Sin costo de la grifería. |
| Cambio de sifón bajo mesada | reparación | 850 | 1.400 | No | Sin costo del sifón. |
| Cambio de llave de paso | reparación | 1.000 | 2.000 | No | Requiere corte de agua. Sin costo de la llave. |
| Instalación / cambio de inodoro | instalación | 1.800 | 2.600 | No | Sin inodoro ni mochila. |
| Instalación / cambio de bidet | instalación | 1.500 | 2.000 | No | Sin bidet ni grifería. |
| Cambio / instalación de bacha | instalación | 1.350 | 2.000 | No | Sin bacha ni grifería. |
| Instalación de lavarropas | instalación | 800 | 1.000 | No | Requiere conexión de agua y desagüe. |
| Instalación de secarropas | instalación | 1.200 | 2.000 | No | Requiere conexión eléctrica adecuada. |
| Instalación de lavavajillas | instalación | 1.500 | 2.500 | No | Requiere conexión de agua y desagüe. |
| Instalación de lavasecarropas | instalación | 1.500 | 2.000 | No | Requiere conexión de agua y desagüe. |
| Colocación / cambio de bomba de agua | instalación | 2.000 | 2.200 | Sí | Sin costo de la bomba. |
| Colocación / cambio de tanque de agua | instalación | 3.500 | 4.000 | Sí | Sin costo del tanque. |
| Instalación de calefón a gas | instalación | 1.600 | 1.900 | Sí | Sin costo del calefón. |
| Instalación de rejilla de ventilación | instalación | 1.500 | 2.300 | No | Obligatoria para habilitación. Sin costo de la rejilla. |
| Prueba de hermeticidad | certificación | 1.500 | 2.000 | No | Incluye certificado. Varía según metros a probar. |

**Referencia de obra nueva (con materiales incluidos):**
- Instalación interior completa de un cuarto de baño (inodoro, lavatorio, bañera, bidet) en tubo PE-X: ~$13.607 UYU por unidad (fuente: generador de precios CYPE Uruguay).

---

## 3. Parámetros de ajuste (variables del modelo)

| Parámetro | Valor sugerido | Descripción |
|---|---|---|
| tarifa_hora_montevideo | 350 – 450 | Tarifa horaria de mano de obra en Montevideo. |
| recargo_urgencia_pct | 0.20 – 0.30 | Recargo por trabajo fuera de horario o urgencia. |
| margen_ganancia_pct | 0.20 | Margen típico aplicado sobre materiales + adicionales. |
| costo_materiales_rango | 500 – 2.000 | Materiales (cañerías, accesorios) según el proyecto. |
| materiales_basicos_emergencia | ~650 | Tope de materiales básicos por hecho (teflón, soldadura, flexibles). |
| costo_traslado | a definir | Desplazamiento del operario. Suele incluirse en presupuestos formales. |

---

## 4. Cómo se estructura un presupuesto (modelo de cálculo)

Un presupuesto del rubro se ordena en cuatro bloques: **materiales, mano de obra, costos adicionales y totales.**

### 4.1 Formas de cotizar la mano de obra
- **Por tarea:** proyectos pequeños. Se calcula según el tiempo estimado de cada actividad (usar tabla del punto 2).
- **Por jornada / por etapas:** obras grandes. Se divide en etapas con días estimados por cada una.
- **Por hora:** reparaciones puntuales (usar tarifa del punto 1).

### 4.2 Fórmula práctica de mano de obra
```
Precio de mano de obra = (Costo de materiales + Costos adicionales) × (1 + Margen de ganancia)
                         + (Tarifa por hora × Horas estimadas)
```
Ejemplo: materiales $800 + adicionales $100 = $900 × 1,20 = $1.080.
Más tiempo de trabajo: $50/h × 10 h = $500. **Total mano de obra ≈ $1.580.**

### 4.3 Ejemplo de presupuesto simple (instalar inodoro en Montevideo)
| Concepto | Monto (UYU) |
|---|---|
| Mano de obra | 800 |
| Materiales | 600 |
| **Total** | **1.400** |

---

## 5. Estructura de datos sugerida para el modelo

### Tabla A — Catálogo de servicios
```
id | nombre_servicio | categoria | precio_min | precio_max | unidad | incluye_materiales | requiere_matriculado | tiempo_estimado_hs
```

### Tabla B — Parámetros de ajuste
```
tarifa_hora_montevideo | recargo_urgencia_pct | margen_ganancia_pct | costo_traslado | costo_materiales_min | costo_materiales_max
```

### Tabla C — Plantilla de presupuesto
```
cliente_id | fecha | items[] (servicio_id, cantidad, precio_unit, subtotal)
          | subtotal_mano_obra | subtotal_materiales | costos_adicionales | total
```

---

## 6. Notas comerciales del rubro (prácticas habituales en Montevideo)

- Casi todos los prestadores ofrecen **"presupuesto sin cargo"** como gancho comercial.
- La **visita de control** ($400–$500) suele cobrarse solo si NO se contrata el trabajo.
- Trabajos que requieren matriculado habilitado: tanques, bombas, calefón a gas, conexiones de saneamiento.
- Modalidad de abono mensual frecuente para edificios y comercios (mantenimiento, limpieza de graseras, destapaciones).
- Servicios habituales 24h: destapaciones, pérdidas, problemas de cisterna.

---

## 7. Limitaciones de los datos

- Los precios por tarea provienen mayormente de una sola fuente de referencia (Genz Clima, 2026); tomar como orientativos.
- Los valores varían según localidad, complejidad del trabajo y experiencia del profesional, y no son vinculantes.
- **Acción recomendada:** relevar 3–4 presupuestos reales de sanitarios de Montevideo para calibrar los rangos antes de usar el modelo en producción.

---

## 8. Fuentes consultadas

- Genz Clima — Precios de Servicios Sanitarios en Uruguay 2026
- Home Solution Uruguay — Precios de referencia (sanitario)
- CYPE Ingenieros — Generador de precios de la construcción (Uruguay)
- Inyectoplast — Cómo cotizar un proyecto sanitario / cálculo de mano de obra
- Relevamiento de prestadores en Montevideo (ServiHogar, Evisos, Planeta Uruguay)
