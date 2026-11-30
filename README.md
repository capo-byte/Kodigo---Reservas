# Kodigo Reservas

Plataforma de disponibilidad y reservas para barberías con varias sucursales:
- **Backend:** API REST con Fastify, TypeScript y PostgreSQL.
- **Frontend (`booking-portal/`):** Portal Next.js de reservas, historial local de confirmaciones y widget embebible. La gestión pública por token y Stripe Elements no están integrados con la API real.

---

## Cómo levantar el proyecto (Local vs Docker)

Ambas opciones usan la API en **http://localhost:3000** (`/health`) y el portal en **http://localhost:3001**. Ejecuta los comandos desde la raíz y usa solo una opción a la vez.

> **⚠️ Si vas a usar local, primero apaga Docker con `docker compose down` para que no choquen los puertos.**
>
> También puedes usar `npm run docker:down`. Antes de iniciar Docker, detén cualquier servidor local que use esos puertos. El portal local tiene el puerto 3001 fijado y fallará si está ocupado.

### Si usas Docker

Necesitas Docker y Docker Compose. Opcionalmente copia `.env.example` a `.env` para configurar las claves de prueba de Stripe; Compose usa sus propias variables `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` para la base interna, no la `DATABASE_URL` local.

```bash
docker compose up -d --build
```

Si ya tenías contenedores del proyecto con los puertos anteriores, este comando los recrea con la nueva configuración. Compose espera a PostgreSQL y aplica las migraciones automáticamente antes de iniciar la API. Si necesitas volver a ejecutar las migraciones:

```bash
docker compose exec api node dist/migrate.js
```

La imagen de la API contiene el código compilado y las dependencias de producción, por lo que `docker compose exec api npm run migrate` no funciona: ese script necesita `src` y `tsx`. La base de Docker queda en un volumen persistente y no se expone al host. `docker compose down` detiene los contenedores sin borrar ese volumen. Cambios en `NEXT_PUBLIC_API_URL` requieren reconstruir el portal con `docker compose up -d --build`. Para peticiones desde el servidor del portal, Compose usa `http://api:3000` dentro de su red.

### Si usas Local

Necesitas Node.js 22 o posterior, npm, pnpm y una instancia local de PostgreSQL. La base de Docker no es accesible desde el host. Crea una base y un usuario local como se explica en [Preparar la base de datos local](#preparar-la-base-de-datos-local).

```bash
docker compose down
cp .env.example .env
cp booking-portal/.env.example booking-portal/.env.local
npm ci
(cd booking-portal && pnpm install)
```

Si ya tienes alguno de los archivos `.env`, consérvalo en lugar de sobrescribirlo. Edita `DATABASE_URL` en `.env` con las credenciales de tu PostgreSQL local y configura las claves de Stripe de prueba si vas a probar pagos. En `booking-portal/.env.local`, mantén `NEXT_PUBLIC_API_URL` y `API_URL` apuntando a `http://127.0.0.1:3000`.

```bash
npm run migrate
npm run dev
```

La migración `004_seed_mibarberia503.sql` crea el negocio de ejemplo, una sucursal y un servicio si faltan. Pulsa **Ctrl+C** para detener el entorno local.

Para la prueba de humo ejecuta `npm run test:e2e` en `booking-portal/` después de instalar Chromium con `npx playwright install chromium`. Para la prueba de carga, instala K6 y usa identificadores de prueba existentes:

```bash
k6 run -e BRANCH_ID=UUID_SUCURSAL -e SERVICE_ID=UUID_SERVICIO -e DATE=2026-12-01 load-test.js
```

Opcionalmente configura `BASE_URL` y `BUSINESS_SLUG`. El escenario consulta disponibilidad sin crear reservas ni datos.

---

## Despliegue en Render

1. Crea PostgreSQL y el servicio backend en la misma región. Usa la URL **interna** de la base como `DATABASE_URL`; no configures `ssl: { rejectUnauthorized: false }`. Render admite conexiones internas sin TLS y exige TLS para conexiones externas. Consulta [conexiones PostgreSQL de Render](https://render.com/docs/postgresql-creating-connecting).
2. Crea un **Web Service Node** desde la raíz del repositorio (Root Directory vacío): Build `npm install && npm run build`, Start `npm start`. Configura `NODE_VERSION=22`, `DATABASE_URL`, `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` en el entorno del servicio. El proceso escucha en `PORT` y por defecto usa `0.0.0.0` en producción; `HOST` puede configurarse explícitamente.
3. `npm start` ejecuta las migraciones pendientes antes de iniciar la API; no necesita un comando adicional de predeploy. La migración `004` agrega el negocio y servicio de ejemplo: revísalos antes de usar la base en producción. Consulta [deploys de Render](https://render.com/docs/deploys).
4. Crea otro **Web Service Node** con Root Directory `booking-portal`, Build `npm install && npm run build` y Start `npm start`. Configura `NODE_VERSION=22`, `API_URL` y `NEXT_PUBLIC_API_URL` con la URL HTTPS pública del backend en Render. La segunda se incorpora al frontend durante el build; reconstruye si cambia. El navegador no puede usar `http://api:3000`, que solo existe en la red de Docker local.

El backend refleja los orígenes en CORS; no sustituye la autenticación ni los permisos RBAC. Antes de producción, acuerda y restringe los orígenes permitidos. El frontend real todavía no incorpora Stripe Elements ni gestión pública de citas por token; el historial de confirmaciones queda en el navegador y no se sincroniza.

## Webhooks de Stripe

En el [Dashboard de Stripe](https://dashboard.stripe.com/webhooks), registra `https://<backend-render>/webhooks/stripe`, selecciona `payment_intent.succeeded` y configura el secreto de firma de ese destino como `STRIPE_WEBHOOK_SECRET` en Render. Usa claves y destinos del mismo modo (prueba o producción). [Guía oficial de Stripe](https://docs.stripe.com/webhooks).

Para desarrollo instala Stripe CLI y ejecuta:

```bash
stripe login
stripe listen --forward-to localhost:3000/webhooks/stripe
```

Copia el `whsec_...` mostrado por **ese listener** a `.env` como `STRIPE_WEBHOOK_SECRET` y recrea el API con `docker compose up -d --no-deps api`. El secreto del CLI difiere del secreto del destino en el Dashboard. La prueba HTTP automatizada usa una base aislada y un evento simulado; no realiza cobros:

```bash
TEST_DATABASE_URL='postgresql://usuario:clave@localhost:5432/base_de_pruebas' \
  node --env-file-if-exists=.env --import tsx --test test/webhook-http.test.ts
```

La prueba envía el evento a un API temporal en un puerto libre, no al contenedor activo. Crea y elimina un esquema propio dentro de `TEST_DATABASE_URL`. Comprueba firma, ocupación, pago, reintentos concurrentes y pago tardío; no reemplaza una prueba de entrega desde Stripe. Si no hay `STRIPE_WEBHOOK_SECRET`, usa un secreto exclusivo de prueba.

---

## Backend (API REST)

### Dependencias del proyecto

El backend requiere Node.js 20.19 o posterior y npm para instalar las dependencias del proyecto en `node_modules`. El archivo `package-lock.json` fija las versiones que instala `npm ci`.

| Paquete | Para qué se usa |
|---|---|
| `fastify` | Servidor HTTP y rutas de la API. |
| `pg` | Conecta Node.js con un servidor PostgreSQL y administra el conjunto de conexiones. |
| `zod` | Valida parámetros y cuerpos de las solicitudes. |
| `stripe` | Integración de pagos online y verificación de webhooks. |
| `fastify-raw-body` | Captura el cuerpo en crudo (`Buffer`) para verificar firmas de Stripe. |
| `typescript` y `tsx` | Comprueban y compilan TypeScript, o ejecutan el código directamente durante desarrollo. |
| `eslint` y `typescript-eslint` | Revisan el código fuente y las pruebas. |
| `@types/node` y `@types/pg` | Proporcionan tipos para Node.js y su cliente PostgreSQL. |

### Preparar la base de datos local

#### 1. Instalar y arrancar PostgreSQL

Instala PostgreSQL 16 o posterior con el paquete o instalador de tu sistema. Asegúrate de tener el servidor y las herramientas de consola `psql` y `pg_isready`. Arranca el servicio de PostgreSQL con el mecanismo indicado por tu instalación y anota el puerto y el usuario administrador que configuraste. [Descargas oficiales de PostgreSQL](https://www.postgresql.org/download/).

En la **terminal del sistema**, ejecuta:

```text
psql --version
pg_isready -h 127.0.0.1 -p 5432
```

El primer comando confirma que el cliente está disponible. El segundo debe mostrar `accepting connections`, que indica que el servidor escucha en esa dirección. Si tu instalación usa otro puerto, reemplaza `5432` en los comandos y en `.env`.

#### 2. Crear el usuario y la base del proyecto

Omite la creación si ya tienes la base y un usuario con permisos para ejecutar las migraciones. Para una instalación nueva, en la **terminal del sistema**, conéctate a la base administrativa `postgres`. El ejemplo usa `postgres` como usuario administrador. Cámbialo si tu instalación usa otro rol.

```text
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

`-U` selecciona el usuario y `-d` selecciona la base. Si el servidor pide contraseña, escribe la del administrador de PostgreSQL. Cuando veas un indicador como `postgres=#`, ya estás **dentro de `psql`**. Escribe solo los comandos, sin copiar ese indicador. [Manual de `psql`](https://www.postgresql.org/docs/16/app-psql.html).

Primero comprueba si ya existen el usuario y la base. Ejecuta cada línea con Enter.

```text
\du reservas
\l reservas
```

Si el rol falta, créalo. La sentencia SQL termina con punto y coma. Espera la respuesta `CREATE ROLE`.

```sql
CREATE ROLE reservas WITH LOGIN;
```

Para asignar la contraseña al rol recién creado, ejecuta la siguiente línea. Escribe la contraseña dos veces cuando se solicite. La consola oculta los caracteres.

```text
\password reservas
```

Si la base falta, créala con `reservas` como propietario para que el usuario pueda crear las tablas al migrar.

```sql
CREATE DATABASE reservas OWNER reservas;
```

Escribe `\q` para regresar a la terminal del sistema.

#### 3. Comprobar el acceso como usuario del proyecto

En la **terminal del sistema**, ejecuta:

```text
psql -h 127.0.0.1 -p 5432 -U reservas -d reservas -W
```

`-W` hace que el cliente te pida la contraseña que elegiste para `reservas`. El indicador `reservas=>` señala que entraste a la base. Ejecuta `\conninfo` para comprobar la base, el usuario, el host y el puerto. Después, escribe `\q` para salir y continuar con la configuración del proyecto.

#### 4. Configurar la conexión y aplicar las migraciones

En la **terminal del sistema**, abre la raíz del repositorio, donde está `package.json`. Comprueba que tienes Node.js 22 o posterior e instala las dependencias:

```text
node --version
npm ci
```

Desde tu editor, copia `.env.example` a un archivo llamado `.env` en la raíz del repositorio. Si ya tienes `.env`, conserva el archivo y actualiza la conexión.

```dotenv
DATABASE_URL=postgresql://reservas:CAMBIAR@127.0.0.1:5432/reservas
PORT=3000
HOST=127.0.0.1
```

Sustituye `CAMBIAR` por la contraseña de PostgreSQL. Si contiene caracteres reservados en una URL, codifícalos en `DATABASE_URL`. Por ejemplo, `@` se escribe como `%40`. En el aviso de `psql` se usa la contraseña original. En este ejemplo, `5432` es el puerto de PostgreSQL y `3000` es el puerto de la API. Mantén `.env` fuera de Git. [Formato de la URL de PostgreSQL](https://www.postgresql.org/docs/16/libpq-connect.html#LIBPQ-CONNSTRING).

Desde la raíz del repositorio, ejecuta:

```text
npm run migrate
```

Este comando aplica las migraciones pendientes a la base indicada en `DATABASE_URL`. PostgreSQL debe estar iniciado. El comando puede finalizar correctamente sin imprimir una lista de tablas.

#### 5. Verificar las tablas y cargar datos iniciales

Vuelve a conectarte a `reservas` con el comando del paso 3. **Dentro de `psql`**, ejecuta una línea a la vez:

```text
\conninfo
\dt public.*
\d public.appointments
```

Deberías ver tablas como `businesses`, `branches`, `appointments` y `schema_migrations`. Para comprobar qué migración se aplicó, ejecuta esta consulta **dentro de `psql`**:

```sql
SELECT name FROM public.schema_migrations ORDER BY name;
```

La migración `004_seed_mibarberia503.sql` crea datos de ejemplo si faltan. Consulta los identificadores en `businesses`, `branches` y `services` para probar la API.

Si el indicador se queda en `postgres-#` o `reservas->`, hay una instrucción SQL pendiente. Pulsa **Ctrl+C** para descartarla. Los comandos de `psql` que empiezan por `\` se ejecutan con Enter y sin punto y coma. Si estás en la base `postgres`, puedes cambiar a `reservas` con `\c reservas` y volver a ejecutar `\conninfo` y `\dt public.*`.

### Ejecutar la API

Sal de `psql` con `\q`. Desde la raíz del repositorio, elige cómo iniciar la API.

**En desarrollo**, ejecuta:

```text
npm run dev
```

La API muestra la dirección en la que escucha, normalmente `http://127.0.0.1:3000`. La terminal queda ocupada mientras el servidor está en ejecución. Usa otra terminal para hacer consultas.

**Para probar la versión compilada**, pulsa **Ctrl+C** en la terminal donde ejecutaste `npm run dev`. Luego ejecuta:

```text
npm run build
node --env-file-if-exists=.env "$(command -v npm)" start
```

`npm start` aplica las migraciones y después inicia la API. Lee las variables del entorno; el comando anterior carga `.env` para ambas etapas. `npm run dev` y `npm start` usan el mismo puerto de forma predeterminada. Ejecuta uno a la vez. El [contrato de la API](docs/arquitectura.md#api) documenta las rutas y permisos.

#### Probar la disponibilidad en el navegador

Usa el `branch_id` y el `service_id` devueltos por el SQL de datos iniciales. Sustituye ambos marcadores en la URL y ajusta el puerto si lo cambiaste en `.env`.

```text
http://127.0.0.1:3000/negocios/mibarberia503/sucursales/ID_SUCURSAL/disponibilidad?date=2026-11-25&serviceId=ID_SERVICIO
```

`date` es el día que quieres consultar en la zona horaria de la sucursal (UTC−6). Usa el formato `AAAA-MM-DD`, con ceros iniciales cuando hagan falta. `2026-11-25` es un ejemplo de formato. Sustitúyelo por una fecha próxima de lunes a sábado. Si escribes `AAAA-MM-DD` literalmente, usas barras o incluyes una hora, la API devuelve `date: valor inválido`.

La respuesta contiene una lista `slots`. Si está vacía, la consulta fue válida y no hay horarios que se puedan reservar para ese día.

### Errores frecuentes (Backend)

| Mensaje o síntoma | Qué revisar |
|---|---|
| `EADDRINUSE: address already in use 127.0.0.1:3000` | El puerto de la API está ocupado. Si ya ejecutaste `npm run dev` o `npm start`, usa esa instancia o detenla con **Ctrl+C** en su terminal antes de iniciar otra. Si Docker está activo, ejecuta `docker compose down`; detén también cualquier otro proceso que use el puerto. |
| La terminal indica que `psql` no existe | Instala las herramientas de consola de PostgreSQL. Si ya están instaladas, agrega su directorio de ejecutables a `PATH` y abre una terminal nueva. |
| `connection refused` o `no response` | Arranca el servicio de PostgreSQL y verifica el puerto con `pg_isready`. |
| `role "reservas" does not exist` | Revisa `\du reservas` desde la sesión del administrador y crea el rol antes de asignar su contraseña o crear la base. |
| `database "reservas" does not exist` | Revisa `\l reservas` y crea la base en la misma instancia a la que te conectas. |
| `password authentication failed` | Comprueba el usuario y su contraseña. Escribe la contraseña original en `psql` y la versión codificada si corresponde en `.env`. |
| `\dt` no muestra tablas | Ejecuta `\conninfo` y verifica que coincida con la conexión en `.env`. Si estás en `postgres`, usa `\c reservas`. Luego ejecuta `\dt public.*`. Si sigue vacío, revisa el resultado de `npm run migrate`. |

### Verificación del código (Backend)

Ejecuta `npm run lint`, `npm run typecheck` y `npm test` antes de solicitar revisión. Para ejecutar la integración con PostgreSQL, configura `TEST_DATABASE_URL` con una base de pruebas separada. El usuario de pruebas necesita permiso para crear esquemas. La suite crea y elimina su propio esquema.

---

## Frontend — Portal de reservas (`booking-portal/`)

El portal usa Next.js, React, TypeScript, Tailwind CSS y shadcn/ui. Con la API real ofrece un servicio por cita, sin seleccionar especialistas. Cada cita ocupa 20 minutos y deja 10 minutos para preparación; el backend valida horarios, disponibilidad y ámbito de sucursal.

| Vista | URL local |
| --- | --- |
| Portal de cliente | `http://localhost:3001/mibarberia503` |
| Widget | `http://localhost:3001/embed/mibarberia503` |
| Panel de negocio | `http://localhost:3001/negocio/<UUID>/agenda` |
| Historial del navegador | `http://localhost:3001/booking/history` |

El historial real muestra copias de confirmaciones guardadas en el navegador; no consulta el estado actual ni permite recuperar citas anteriores. Las rutas de gestión por token, la selección de personal, los servicios múltiples y el pago simulado pertenecen al modo mock. El backend real no emite `manageToken` ni acepta `staffId` o anticipos `DEPOSIT`.

Para iniciar el portal fuera de Docker, configura `API_URL` y `NEXT_PUBLIC_API_URL` en `booking-portal/.env.local` con `http://127.0.0.1:3000` y ejecuta:

```bash
cd booking-portal
npm install
npm run dev -- -p 3001
```

El perfil público lo carga el servidor desde `API_URL/negocios/:slug`. El navegador usa `NEXT_PUBLIC_API_URL` para disponibilidad y reservas. En Docker, `API_URL=http://api:3000` y `NEXT_PUBLIC_API_URL=http://localhost:3000`.

El contrato de reserva real usa `POST /negocios/:slug/sucursales/:branchId/reservas` con `Idempotency-Key` y los campos `firstName`, `lastName`, `serviceId`, `startsAt` y `paymentMode`. Para un pago online se solicita después `POST /negocios/:slug/sucursales/:branchId/pagos/intent` con `{ appointmentId }`; la integración de Stripe Elements aún está pendiente. Más detalles en [arquitectura](docs/arquitectura.md).

El widget puede insertarse en una página externa:

```html
<div data-booking-widget data-slug="mibarberia503" data-base-url="http://localhost:3001"></div>
<script src="http://localhost:3001/widget.js" async></script>
```

Para comprobar el portal, ejecuta `npm run lint`, `npx tsc --noEmit` y `npm run test:e2e` desde `booking-portal/`. La prueba real de historial `e2e/booking-history-real.spec.ts` requiere `BOOKING_E2E_URL` y una API con base de pruebas aislada; crea citas de prueba. Las rutas, servicios y limitaciones están documentados en [docs/arquitectura.md](docs/arquitectura.md).
