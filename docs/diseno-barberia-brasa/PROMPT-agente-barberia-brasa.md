# Tarea: estilo visual «Brasa» para el rubro Barbería + pantalla de carga + animaciones

Trabajás en el sistema de agendamiento (rama de trabajo actual del repo `vocero-barberia`). Vas a implementar un **paquete de estilo propio para el rubro Barbería** llamado **«Brasa»**. Los otros rubros (spa, odontología, genérico) siguen con el tema «Piedra» actual.

**Es solo capa visual y de movimiento.** No cambies lógica de reservas, disponibilidad, permisos, planes, APIs, base de datos, Nea ni WhatsApp.

## Referencias (fuente de verdad visual)

Te adjunto estas imágenes, en la carpeta `documentacion/diseno-barberia-brasa/` (en la raíz de Barberia_crm_dev):

| Archivo | Pantalla |
|---|---|
| `00 Pantalla de carga.png` | Pantalla de carga al entrar (animada; ver sección 4) |
| `01 Reservas celular.png` | Página pública de reservas en celular, paso 1 |
| `02 Reservas computadora.png` | Página pública de reservas en computadora, paso «¿Cuándo?» |
| `03 Ingreso.png` | Ingreso al panel |
| `04 Inicio.png` | Inicio |
| `05 Agenda.png` | Agenda del día por profesional |
| `06 Clientes.png` | Clientes con ficha abierta |
| `07 WhatsApp.png` | Bandeja de WhatsApp |
| `08 Configuracion Barberos.png` | Configuración › Barberos |
| `09 Configuracion WhatsApp.png` | Configuración › WhatsApp (confirmación de turnos) |

También está `Barberia Brasa - pantallas.pdf` con todas juntas. Las pantallas siguen la misma estructura y los mismos datos del boceto funcional que ya implementaste: lo que cambia es el estilo, no los flujos.

## Cómo trabajar

- Mostrame primero un plan corto y esperá mi OK.
- Trabajá por fases, con un commit por fase. Corré typecheck, lint y tests (incluido el de contraste) al final de cada una.
- Al terminar cada fase, mandame capturas a 1440 px y 390 px comparadas con las imágenes.

---

## 1. Arquitectura: paquete de estilo por rubro (no un sistema aparte)

- Brasa es un **tema más** dentro del sistema de temas existente (`src/lib/temas.ts` + tokens de `globals.css`), asociado al rubro **Barbería**.
- Cuando el negocio tiene rubro Barbería, el tema por defecto es **Brasa**. El dueño puede volver a Piedra desde Configuración › Apariencia.
- Componentes, lógica y pantallas son los mismos para todos los rubros. Brasa cambia:
  - tokens (colores, radios, sombras);
  - tipografía;
  - algunos detalles decorativos (brillo rojo, nombre gigante detrás de la foto en Ingreso y en la página de reservas).
- Los detalles decorativos van como variantes activadas por el tema (por ejemplo `data-tema="brasa"`), no como pantallas duplicadas.
- El color de acento sigue siendo white-label. El rojo de Brasa es el valor por defecto de una barbería, y el dueño puede cambiarlo en Configuración › Marca.

## 2. Tokens de Brasa

**Superficies y texto (tema oscuro único)**

| Uso | Valor |
|---|---|
| Fondo de página | `#0D0C0B` |
| Barra lateral / pie fijo | `#080707` |
| Superficie (tarjetas) | `#171513` |
| Superficie 2 (chips, campos secundarios) | `#211E1B` |
| Borde | `#2E2925` |
| Borde fuerte | `#3A332E` |
| Texto | `#F5EFE8` |
| Texto 2 | `#B9AFA5` |
| Texto 3 (etiquetas) | `#8C837A` |

**Acento y brillo**

| Uso | Valor |
|---|---|
| Acento (rellenos, botón primario; texto blanco encima, 5:1) | `#D2301A` |
| Acento como texto sobre negro / palabra en cursiva | `#FF5A3C` |
| Brillo (solo decorativo: sombras, línea de "ahora", barras) | `#FF4A2B` |
| Fondo de lo seleccionado / en curso | `#2A120C` con borde del acento |

- Sombra del botón primario: `0 8px 24px -8px rgba(255,74,43,.55)`.
- Fondos de portada: degradé radial `#7A1A0C → #2A0D07 → #0D0C0B`.

**Estados**

| Estado | Texto | Fondo |
|---|---|---|
| Confirmada | `#7FE0A3` | `#1E3325` |
| Sin confirmar | `#F2C46B` | `#3A2A0C` (borde punteado `#8A6A2E`) |
| En curso | `#FFFFFF` | acento `#D2301A` |
| Realizada | texto 2 | superficie 2 |
| Bloqueo | rayado `#211E1B` / `#0D0C0B` | — |

**Forma**
- Radios: 12 px (controles cuadrados y logo), 14–18 px (tarjetas), 999 px (botones, chips, buscadores y selectores segmentados: en Brasa los botones son pastillas).
- Bordes de 1 px. La profundidad la dan el borde y el brillo rojo, no sombras grises.
- Áreas táctiles de 44 px mínimo.

**Tipografía** (con `next/font/google`, self-hosted, solo para este tema)
- **Anton** para títulos, en MAYÚSCULAS, tracking 0.01em. Títulos de página 44–46 px, de sección 22 px, números grandes de indicadores 30–34 px, horas de la agenda 18–22 px.
- **Instrument Serif itálica** para la palabra de acento del título, en el color `#FF5A3C` y en minúsculas: «AGENDA *de hoy*», «BUEN DÍA, *Martín*», «RESERVÁ *tu turno*».
- **Inter** para todo lo demás. Cifras con `tabular-nums`.
- Etiquetas pequeñas: Inter 11 px, peso 600, mayúsculas, tracking 0.12em, color texto 3.
- Con el tema Brasa no cargues Urbanist, Archivo ni otras familias (ver el tema de rendimiento ya hecho).

**Contraste:** agregá Brasa al test `contraste-temas`. Todo texto ≥ 4.5:1 y los iconos ≥ 3:1. El brillo `#FF4A2B` nunca se usa para texto chico.

## 3. Pantallas

Seguí las imágenes pantalla por pantalla. Puntos clave:
- **Barra lateral:** bloque del negocio (cuadrado de acento con iniciales en Anton + nombre en Anton + «Barber club · ciudad»). El ítem activo es una pastilla roja con texto blanco. Configuración y el usuario van abajo.
- **Títulos de cada pantalla** con el patrón Anton + palabra en Instrument Serif roja.
- **Agenda:** grilla con columnas por profesional. La línea de "ahora" va en `#FF4A2B` con brillo y pasa **por detrás** de las tarjetas. El turno en curso tiene fondo `#2A120C`, borde de acento y la etiqueta «En curso» en blanco.
- **Ingreso:** mitad izquierda con el nombre del local gigante detrás de la foto (Anton ~210 px), línea roja diagonal con brillo y «Barbería *desde 2016.*» abajo. Mitad derecha con el formulario.
- **Página de reservas:** cabecera con nombre en Anton + «BARBER CLUB». En celular hay una portada corta con el nombre grande detrás de la foto y la barra de progreso de 4 pasos con brillo. Lo elegido lleva borde de 2 px del acento y fondo `#2A120C`. Botón «Continuar →» en pastilla roja fijo abajo.
- **Fotos:** la foto del local o del barbero se carga en Configuración › Marca (campo nuevo «Foto de portada», opcional). Sin foto, se muestra solo el degradado con el nombre.
- **WhatsApp:** los mensajes de la IA van en `#2A120C` con la etiqueta «IA» en `#FF5A3C`. Los del cliente van en superficie con borde.
- **Celular del panel:** aplicá el mismo tema a la navegación inferior y a las vistas móviles que ya existen (Agenda en lista, Inicio, bandeja), con la misma lógica de colores y tipografía.

## 4. Pantalla de carga al entrar

Ver `00 Pantalla de carga.png` (y el tablero animado en el lienzo de diseño).

- **Cuándo se muestra:**
  - al abrir el panel (después del login y en la primera carga de la app);
  - al abrir la página pública de reservas.
  - **No** en cada cambio de sección: ahí van los esqueletos de `loading.tsx`.
- **Qué muestra:**
  - el logo del negocio (si subió uno en Marca) o el cuadrado con iniciales;
  - el nombre del negocio en Anton grande;
  - «barber club» (o el subtítulo que configure) en Instrument Serif roja;
  - una barra fina de progreso con brillo.
- **Animación** (≈1,2–1,8 s en total, CSS puro, sin librerías pesadas):
  1. El logo entra escalando de 0.6 a 1 con un leve giro y queda con un pulso de halo rojo.
  2. El nombre sube y aparece (40 px → 0, opacidad 0 → 1), con un barrido de brillo que lo cruza.
  3. Una línea roja diagonal cruza la pantalla.
  4. La barra se llena.
  5. Al terminar, todo se desvanece y escala levemente hacia la pantalla real.
- **Reglas:**
  - Nunca retrasa al usuario: se oculta en cuanto la app está lista. Si la app carga en menos de 600 ms, mostrala igual como mínimo ~600 ms para que no parpadee, y como máximo 2,5 s.
  - Se muestra una sola vez por sesión del navegador (guardalo en `sessionStorage`).
  - Con `prefers-reduced-motion: reduce`: sin animación, solo un fundido corto.
  - En el tema Piedra (otros rubros) usa la misma estructura con los colores de Piedra.

## 5. Movimiento en todo el sistema: que se sienta fluido

Nada debe "aparecer de golpe". Definí un sistema de movimiento central y usalo en todos los componentes.

**Tokens de movimiento** (variables CSS):
- `--dur-rapida: 120ms` (hover, presionado)
- `--dur-media: 200ms` (aparición de elementos, cambio de estado)
- `--dur-lenta: 320ms` (paneles laterales, modales, cambio de pantalla)
- `--curva: cubic-bezier(.2,.8,.2,1)` (salida suave) y `--curva-entrada: cubic-bezier(.4,0,1,1)` (para lo que se va)

**Hover y presionado:**
- **Botones primarios:** al pasar el mouse, el brillo de la sombra crece y el botón sube 1 px. Al presionar, vuelve a 0 y escala 0.98.
- **Botones secundarios / pastillas:** el borde pasa a texto 2 y el fondo a superficie 2.
- **Tarjetas clicables** (turnos de la agenda, clientes, chats, servicios de la página de reservas, horarios): el borde pasa a borde fuerte, el fondo se aclara un paso y la tarjeta sube 1–2 px. Los turnos de la agenda muestran un leve brillo del color de su estado.
- **Navegación lateral:** el fondo del ítem aparece con fundido. La pastilla roja del ítem activo **se desliza** al nuevo ítem al cambiar de sección (posición animada, no salto).
- **Selectores segmentados** (Hoy/Semana/Mes, Día/Semana/Lista): la pastilla seleccionada se desliza entre opciones.
- **Campos de texto:** al enfocar, el borde pasa al acento con un anillo suave. Foco visible siempre (también con teclado).
- **Enlaces de texto:** subrayado que crece de izquierda a derecha.

**Aparición y transiciones:**
- **Cambio de sección:** el contenido nuevo entra con fundido + 8 px hacia arriba (`--dur-media`). Usá la View Transitions API si está disponible en Next.js, si no, CSS. Los esqueletos de `loading.tsx` usan un brillo que recorre de izquierda a derecha.
- **Listas** (turnos, clientes, chats, servicios): entrada escalonada de 30–40 ms entre elementos, máximo 8 elementos animados (el resto aparece directo).
- **Paneles laterales** (ficha del cliente, panel del turno, nueva reserva): entran deslizando desde la derecha con fundido (`--dur-lenta`), y el fondo se oscurece con fundido.
- **Modales y menús:** escala 0.96 → 1 + fundido.
- **Toasts / avisos:** entran desde abajo y se van con fundido.
- **Página de reservas:**
  - al pasar de paso, el contenido se desliza lateralmente (adelante/atrás según la dirección);
  - la barra de progreso se llena animada;
  - al elegir un horario o servicio, la selección hace un "pop" corto (escala 1.02 → 1).
- **Datos que cambian:**
  - los números de los indicadores de Inicio cuentan hasta su valor al cargar (≤ 600 ms);
  - las barras de "Más pedidos" crecen desde 0;
  - un turno que cambia de estado por SSE hace un destello suave del color del estado.
- **Agenda:** la línea de "ahora" avanza sola (cada minuto) con transición suave.

**Reglas del movimiento:**
- Animá solo `transform` y `opacity` (y `box-shadow` en hovers), nunca `width`, `height`, `top` ni `left` en listas largas, para que vaya fluido en celulares de gama baja.
- Sin librerías pesadas. Si una animación lo necesita de verdad, proponémelo antes (por ejemplo, Motion/Framer Motion solo en componentes concretos y cargado diferido).
- **`prefers-reduced-motion: reduce`:** desactivá desplazamientos, escalas, escalonados, contadores y barridos. Dejá solo fundidos cortos de ≤ 120 ms. Testealo.
- El movimiento no puede empeorar el rendimiento logrado en la parte de optimización: medí antes y después y entregame la tabla.

## 6. Criterios de aceptación

- [ ] Con rubro Barbería, el sistema se ve como las imágenes 01–09 (estructura, colores, tipografías y espaciado), a 1440 px y a 390 px.
- [ ] Los otros rubros siguen en Piedra sin cambios. Desde Configuración › Apariencia se puede pasar de Brasa a Piedra.
- [ ] El acento sigue siendo white-label: cambiarlo en Marca cambia todo lo rojo de la interfaz (menos el brillo decorativo, que se deriva del acento).
- [ ] La pantalla de carga funciona al entrar al panel y a la página de reservas, una vez por sesión, y respeta el movimiento reducido.
- [ ] Todo lo clicable tiene hover, presionado y foco. Paneles, modales, listas y cambios de sección aparecen con transición. Nada aparece de golpe.
- [ ] Test de contraste con Brasa en verde. Sin colores literales nuevos en componentes (todo por tokens).
- [ ] Rendimiento igual o mejor que antes (tabla antes/después).
- [ ] Entregame: capturas finales, un video o GIF corto de la pantalla de carga y de las transiciones (cambio de sección, panel lateral y página de reservas), y la lista de archivos tocados por fase.
