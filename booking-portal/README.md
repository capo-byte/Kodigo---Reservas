This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Panel de negocio

El panel administrativo está conectado a la API Fastify real. Rutas:

```text
/negocio/[slug]           → Resumen del día, ingresos y revisiones
/negocio/[slug]/agenda    → Agenda diaria y semanal
/negocio/[slug]/pagos     → Ingresos, revisiones y reembolsos
/negocio/[slug]/servicios → Actualización de tarifas por UUID
```

Por ejemplo: [`/negocio/mibarberia503`](/negocio/mibarberia503).

### Conexión con la API

La API no expone un endpoint de login ni un directorio de negocios/sucursales. Por eso el
panel abre una pantalla de conexión donde se ingresan:

- `businessId` y `branchId` (UUID de `businesses` y `branches`).
- El identificador público (`mibarberia503`), usado por las rutas públicas de disponibilidad y reservas.
- El token Bearer emitido por el backend.

El token se guarda **solo en `sessionStorage`** de la pestaña, nunca en el repositorio ni en
variables `NEXT_PUBLIC_*`, y la API valida negocio, sucursal y rol en cada operación. Para
desconectar, usa el botón del menú lateral.

Configura el frontend en `booking-portal/.env.local` (hay una plantilla en `.env.example`):

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:4000

# Opcionales: solo rellenan el formulario de conexión. No son secretos.
NEXT_PUBLIC_BUSINESS_ID=
NEXT_PUBLIC_BRANCH_ID=
NEXT_PUBLIC_BUSINESS_SLUG=mibarberia503

BUSINESS_NAME=Mi Barbería 503
BUSINESS_CURRENCY=USD
```

El backend debe estar migrado y con datos. Los pasos para crear negocio, sucursal, servicios,
usuario y token están en
[`docs/arquitectura.md`](../docs/arquitectura.md#datos-iniciales).

### Flujos soportados por el backend

| Vista | Operaciones |
|---|---|
| Resumen | Agenda de hoy y de 7 días, conteo de citas, ingresos históricos y revisiones de pago. |
| Agenda | Día/semana, crear reserva pública, reprogramar (formulario o arrastrando), completar, inasistencia y registrar pago. |
| Pagos | Totales por receptor, autorizar y emitir reembolsos de pagos en revisión. |
| Tarifas | `PATCH` del precio de un servicio; los UUID se descubren desde la agenda. |

La agenda usa los 20 minutos de duración definidos por el dominio; la API solo devuelve el
inicio de cada cita. Las fechas locales se interpretan en UTC−6 (`America/El_Salvador`).

### Funciones que el backend no expone y el panel **no** incluye

- Login, directorio de negocios/sucursales o listado de usuarios.
- Especialistas, salas, equipos o asignación de personal.
- Catálogo de servicios: listar, crear, renombrar, cambiar duración o eliminar. Solo se actualiza el precio por UUID.
- Clientes: alta, edición, historial o notas.
- Bloqueos de horario, horarios de atención y políticas de cancelación.
- Cancelar o eliminar citas.
- Ingresos filtrados por fecha o por cita (la API solo entrega totales históricos por receptor).

Los reembolsos requieren dos roles distintos: el token con rol `admin` autoriza y el token con
rol `receptionist` emite. El panel muestra ambas acciones y la API devuelve `403` si el token
no tiene el rol correspondiente.

### Verificación

```bash
cd booking-portal
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

Para probar el panel con datos reales, levanta la API (`pnpm dev:api` en la raíz) y el frontend
(`pnpm dev` en `booking-portal`). El portal público y su flujo de reservas no se modificaron.

### Pruebas del panel de negocio

Hay dos suites específicas:

1. **API administrativa** (`test/business-admin.test.ts`): agenda, autorización, aislamiento,
   reprogramación, inasistencia, completar, pagos, revisiones, ingresos, reembolsos y tarifas.
   Usa `pg` y `app.inject`, sin navegador.

   ```bash
   cd /home/alk/GitHub/Kodigo---Reservas

   TEST_DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:5432/reservas_test' \
   STRIPE_SECRET_KEY=sk_test_placeholder \
   STRIPE_WEBHOOK_SECRET=whsec_placeholder \
   npm test
   ```

   Crea una base de pruebas desechable y ejecuta todas las suites. Si
   `TEST_DATABASE_URL` no está definida, las suites de integración se omiten.

2. **E2E del dashboard** (`booking-portal/e2e-business/`): conecta el panel con un token real,
   valida resumen, agenda, completar cita, crear reserva con disponibilidad, pagos y tarifas.

   ```bash
   cd /home/alk/GitHub/Kodigo---Reservas/booking-portal
   pnpm exec playwright install chromium   # una sola vez
   pnpm test:e2e:business
   ```

   La suite crea y siembra `reservas_business_e2e`, levanta la API en `4100` y Next.js en
   `3101`, y usa `.next-e2e` para no chocar con un `next dev` abierto. Requiere PostgreSQL y
   `psql`; por defecto usa `postgres/postgres` y permite sobreescribir la conexión con
   `BUSINESS_TEST_DATABASE_URL`, `PGHOST`, `PGPORT`, `PGUSER` y `PGPASSWORD`.

   El token y los UUID de prueba viven en `e2e-business/fixtures.ts` y `e2e-business/seed.sql`.
   Son datos desechables, no credenciales de producción.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
