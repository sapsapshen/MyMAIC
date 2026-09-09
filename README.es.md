# MyMAIC

[简体中文](./README.md) | [English](./README.en.md) | [Español](./README.es.md)

> MyMAIC es la plataforma de generacion y entrega de aulas con IA de aristAI. Convierte un tema docente, un prompt o un PPT en una clase multiagente, materiales trilingues, narracion con Edge TTS en la nube, video renderizado con HyperFrames y un MP4 descargable.

## Que es MyMAIC

MyMAIC no es solo una interfaz de chat. Es una cadena completa de produccion educativa:

- toma un requisito docente,
- lo organiza como escenas, objetivos y diapositivas,
- sintetiza la narracion en local,
- renderiza el video en local,
- y entrega el resultado mediante superficies de aula, cuenta y suscripcion.

Eso es lo que hace valioso al proyecto: une orquestacion educativa, generacion multimedia y una capa de producto real dentro del mismo repositorio.

> Las capturas siguientes fueron tomadas automaticamente desde la web local en ejecucion el 2026-04-23 y guardadas en `public/images/readme/`.

## Tecnologias principales

### 1. Sintesis de voz con Edge TTS en la nube

MyMAIC usa `edge-tts` como Provider principal de narracion para la generacion de video. El runtime utiliza el motor Edge TTS de Microsoft (las mismas voces neuronales del navegador Edge, como `zh-CN-XiaoxiaoNeural`, `en-US-JennyNeural`) para sintesis de narracion trilingue, sin necesidad de GPU local ni archivos de modelo.

- soporta sintesis individual y por lotes,
- el flujo de slideshow usa Edge TTS para narracion cloud-first,
- valida que el runtime este listo antes de aceptar tareas,
- y mantiene una abstraccion de Provider para no acoplar el producto a un solo backend.

### 2. Generacion de video orientada por texto con HyperFrames

El modo de video actual es `local-ppt-slideshow`. En lugar de delegar el video a una API opaca, MyMAIC transforma titulos, bullets y narracion en una composicion renderizable de HyperFrames y despues empaqueta el resultado como MP4 local.

- el texto de diapositivas se convierte en assets de escena,
- HyperFrames se ocupa del render final,
- ffmpeg realiza el empaquetado y la codificacion,
- la salida de progreso se refleja en el estado de tarea de la UI,
- y la comprobacion de estabilidad del archivo evita falsos fallos al finalizar.

![Captura de Video Lab](public/images/readme/video-lab-2026.png)

*Video Lab muestra el laboratorio de render local con prompt, formato, duracion, resolucion y vista previa de salida.*

### 3. Colaboracion multiagente configurable

MyMAIC modela la generacion del aula como un sistema de agentes configurable. `CourseDraft.agentConfig` expone el modo de colaboracion, los IDs de agentes activos y el numero maximo de rondas, mientras que la libreria compartida aporta roles de profesor, asistente y estudiante.

- `selectedIds` define que roles participan,
- `maxDiscussionRounds` controla la profundidad sin expansion infinita,
- la cobertura minima de roles mantiene el equilibrio del aula,
- y la misma salida multiagente alimenta aula, quiz y MentorPal.

```mermaid
flowchart LR
    A[Teaching Requirement] --> B[Agent Config]
    B --> C[AI Teacher]
    B --> D[AI Assistant]
    B --> E[Curious Student]
    C --> F[Scene Draft]
    D --> F
    E --> F
    F --> G[PPT and Narration]
    G --> H[Classroom Runtime]
    G --> I[Local Video Task]
```

### 4. Entrega trilingue y capa de producto

MyMAIC soporta `zh-CN`, `en-US` y `es-ES` en tipos, UI y payloads de aula. Ademas, las superficies de cuenta, temas, precios y derechos de uso viven dentro del producto real y no como maquetas separadas.

- los payloads trilingues son ciudadanos de primera clase,
- el cambio de tema forma parte del shell de la app,
- la logica de precios y entitlements ya esta en runtime,
- y la experiencia de entrega se comporta como producto, no como demo aislada.

![Captura de Theme Settings](public/images/readme/theme-settings-2026.png)

*La pagina de configuracion visual enseña el sistema de temas reutilizado por las experiencias de preview y classroom.*

![Captura de Pricing Flow](public/images/readme/pricing-flow-2026.png)

*La pagina de precios demuestra empaquetado de derechos para profesor y estudiante, metodos de pago y confirmacion de checkout.*

## Vista general del stack

| Capa | Tecnologias | Responsabilidad |
| --- | --- | --- |
| Framework | Next.js 16, React 19, TypeScript 5.9 | App Router, Route Handlers y tipado estricto |
| Estado y validacion | Zustand 5, Zod 4 | estado cliente, settings, validacion de requests |
| PPT y contenido | PptxGenJS, JSZip | generacion, parsing y reutilizacion de diapositivas |
| Voz local | Edge TTS, Minimum, Python runtime | narracion y jobs de voz |
| Video local | HyperFrames 0.4, ffmpeg | composicion, render y MP4 final |
| Datos y producto | PostgreSQL 16, auth y billing | cuentas, entitlements y ownership |
| UI y movimiento | Motion, GSAP | transiciones y superficies del producto |

## Arquitectura

```mermaid
flowchart LR
    A[Prompt / PPT / Runtime Settings] --> B[Next.js UI]
    B --> C[Route Handlers API]
    C --> D[Generation Orchestrator]
    D --> E[Agent Collaboration]
    D --> F[PPT Pipeline]
    D --> G[Edge TTS Narration]
    D --> H[HyperFrames Render]
    G --> I[Audio Files]
    H --> J[ffmpeg Packaging]
    J --> K[MP4 Output]
    C --> L[Task Snapshot and Polling]
    C --> M[PostgreSQL Auth and Billing]
```

## Secuencia de ejecucion

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web App
    participant A as Agent Orchestrator
    participant T as Edge TTS
    participant H as HyperFrames
    participant F as ffmpeg

    U->>W: Submit topic or PPT
    W->>A: Build scenes, roles, and deck draft
    A-->>W: Structured classroom content
    W->>T: Synthesize narration per slide
    T-->>W: Audio assets
    W->>H: Render composition
    H-->>F: Scene output
    F-->>W: Final MP4
    W-->>U: Poll progress and deliver output
```

## Estructura del proyecto

```text
src/
  app/
    api/
      auth/
      billing/
      generate/
      generate-classroom/
      parse-pdf/
      transcription/
      tts/
      video-generation/
    classroom/
    generation-preview/
    pptx-preview/
    settings/
    video-lab/
  components/
  lib/
    hooks/
    server/
    store/
minimum/
  cli.py
  audiodit/
public/
  images/
```

### Configuración de Desarrollo
#### Requisitos Previos
- Node.js 20+
- npm 10+
- Python 3.11+
- ffmpeg disponible en PATH (o `FFMPEG_PATH`)
- Opcional para extracción de snapshots de PPT:
  - LibreOffice (`soffice`) en PATH (o `SOFFICE_PATH`)
  - poppler `pdftoppm` en PATH (o `PDFTOPPM_PATH`)

#### Instalación
```bash
npm install
```

#### PostgreSQL local (sin Docker)
Este proyecto ya está preparado para usar PostgreSQL local con el sistema de cuentas y facturación.

1. Copia `.env.example` a `.env.local` si todavía no existe.
2. Define `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/mymaic` en `.env.local`.
3. Prepara el runtime portable y el directorio de datos:

```bash
npm run db:bootstrap-local
```

4. Inicia la base de datos portable incluida:

```bash
npm run db:start-local
```

5. Aplica las migraciones del esquema:

```bash
npm run db:migrate
```

6. Inicia la aplicación:

```bash
npm run dev
```

Notas:
- No hace falta Docker para desarrollar con la base de datos local.
- `db:bootstrap-local` descarga los binarios portables de PostgreSQL 16 en `.local/postgresql-16/` e inicializa el clúster en `.local/postgres-data/`.
- `db:start-local` se detiene si el puerto `5432` pertenece a otra instancia de PostgreSQL.
- Este flujo es solo para Windows porque los scripts auxiliares usan PowerShell y binarios de PostgreSQL para Windows.
- Puedes detener la base de datos local con `npm run db:stop-local`.

#### Ejecución en desarrollo
```bash
npm run dev
```
El puerto predeterminado es `3002`.

#### Build y ejecución en producción
```bash
npm run build
npm run start
```

### Variables de Entorno
#### Core
- `NODE_ENV` - modo estándar de runtime de Next.js
- `DATABASE_URL` - cadena de conexión PostgreSQL para cuentas, facturación, roles, suscripciones y propiedad de clases

#### ASR
- `ASR_PROVIDER` (`mock` | `openai-whisper`)
- `OPENAI_API_KEY` o `ASR_OPENAI_API_KEY`
- `OPENAI_BASE_URL` o `ASR_OPENAI_BASE_URL`
- `ASR_OPENAI_MODEL` (por defecto: `whisper-1`)
- `ASR_TIMEOUT_MS`

#### TTS (runtime local minimum)
- `TTS_PROVIDER` (`minimum-local` | `mock`)
- `MINIMUM_TTS_PYTHON` (por defecto: `python`)
- `MINIMUM_TTS_CLI` (por defecto: `minimum/cli.py`)
- `MINIMUM_TTS_MODEL_DIR` (ruta local o id de modelo HF)
- `MINIMUM_TTS_DEVICE` (`auto` | `cuda` | `cpu`)
- `MINIMUM_TTS_MIRROR` (`huggingface` | `hf-mirror`)
- `MINIMUM_TTS_NFE`
- `MINIMUM_TTS_GUIDANCE_METHOD` (`cfg` | `apg`)
- `MINIMUM_TTS_GUIDANCE_STRENGTH`
- `MINIMUM_TTS_TIMEOUT_MS`
- `MINIMUM_TTS_SEED`

#### TTS con Edge TTS en la nube
- `EDGE_TTS_VOICE_ZH`
- `EDGE_TTS_VOICE_EN`
- `EDGE_TTS_VOICE_ES`
- `EDGE_TTS_TIMEOUT_MS`
- `EDGE_TTS_COMMAND`

#### Render de Video
- `HYPERFRAMES_CMD`
- `FFMPEG_PATH`
- `SOFFICE_PATH`
- `PDFTOPPM_PATH`
- `LOCAL_PPT_CONCAT_TIMEOUT_MS`
- `LOCAL_PPT_ENABLE_DECK_SNAPSHOT`
- `LOCAL_PPT_ALLOW_UNSAFE_OFFICE_SNAPSHOT`

### Guía de Despliegue
#### Despliegue en host único (línea base recomendada)
1. Preparar dependencias de runtime (Node.js, Python, ffmpeg, soffice/pdftoppm opcionales).
2. Configurar variables de entorno según la estrategia ASR/TTS.
3. Ejecutar `npm run build` y `npm run start`.
4. Colocar un reverse proxy (Nginx/Caddy) delante del puerto `3002`.
5. Asegurar espacio en disco suficiente para artefactos temporales de render.
6. Habilitar supervisión de procesos (systemd/pm2) para resiliencia en reinicios.

#### Notas de capacidad y escalado
- El renderizado de video es intensivo en CPU/GPU e I/O.
- Separar API y jobs pesados de render en hosts dedicados cuando aumente el tráfico.
- Usar cola e aislamiento de workers para tareas multimedia de larga duración.

### Notas Operativas y Consideraciones
- La generación local de video puede producir archivos temporales grandes.
- Mantener `.tmp/` y directorios temporales fuera de Git.
- En entornos Windows, asegurar configuración estable de codificación/rutas de Python.
- La primera carga de modelo TTS en `minimum` puede tardar más (cold start).
- Validar explícitamente rutas de ffmpeg/soffice/pdftoppm en producción.

### Consideraciones de Seguridad
- No subir nunca secretos de proveedores al repositorio.
- Usar inyección de secretos por entorno en producción.
- Proteger rutas API con rate limits y validación de request.
- Restringir permisos en directorios de salida/media.

### Solución de Problemas
- `npm run dev` falla por conflicto de puerto:
  - Otro proceso está usando `3002`; detenerlo o cambiar el puerto.
- `npm run db:migrate` indica `DATABASE_URL is not configured`:
  - Verifica que `.env.local` tenga un `DATABASE_URL` válido. El script de migración ahora lee `.env.local` directamente.
- La base de datos local no está disponible:
  - Iníciala con `npm run db:start-local` y vuelve a intentar la migración o la petición.
- Runtime TTS no disponible:
  - Verificar `MINIMUM_TTS_CLI`, `MINIMUM_TTS_PYTHON` y configuración del modelo.
- Tarea de video bloqueada/fallida:
  - Comprobar disponibilidad de ffmpeg y permisos en directorios temporales.
- Falla extracción de snapshots de PPT:
  - Confirmar que `soffice` y `pdftoppm` estén instalados y ejecutables.
