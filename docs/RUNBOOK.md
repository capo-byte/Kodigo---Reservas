# Recuperación local de Kodigo Reservas

Requisitos: Docker Compose y puertos 3000 y 3001 disponibles. Ejecuta los comandos desde la raíz del repositorio. No elimines el volumen de PostgreSQL para recuperar el entorno.

## 1. Liberar el puerto del portal

Estos comandos detienen procesos Node locales y el proceso que ocupa el puerto 3001:

```bash
pkill -f '[n]ode' || true
fuser -k 3001/tcp || true
lsof -i :3001 || ss -ltnp | grep 3001 || true
```

## 2. Construir e iniciar los contenedores

La imagen del API copia `db/migrations`; reconstruye la imagen cuando cambien las migraciones.

Esta guía usa el API en el puerto 3000 y el portal en el 3001. Si tu `docker-compose.yml` conserva los puertos originales (API 4000 y portal 3000), ajusta localmente `api.ports` a `3000:3000` y `portal.ports` a `3001:3000`. Configura también `portal.build.args.NEXT_PUBLIC_API_URL` con `http://localhost:3000` y `portal.environment.API_URL` con `http://api:3000`. Conserva el resto de la configuración.

```bash
docker compose build api
docker compose up -d
docker compose ps
```

Si el puerto 3001 sigue ocupado, repite el paso 1. Si el portal aún no arranca, revisa `docker compose logs portal` y detente.

## 3. Aplicar migraciones

La imagen de producción incluye `dist/` y `db/migrations/`, pero no `src/` ni la dependencia de desarrollo `tsx`. Usa el ejecutor compilado:

```bash
docker compose exec api node dist/migrate.js
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\dt"'
```

También se puede ejecutar `docker compose exec api npm run migrate:dist` en imágenes reconstruidas con ese script. Si falla una migración, conserva la base de datos y revisa el error antes de continuar.

## 4. Verificar los datos iniciales

La migración `004_seed_mibarberia503.sql` crea el negocio, la sucursal Centro y el servicio Corte si faltan. El ejecutor de migraciones no imprime el resultado del `SELECT` final; consulta el UUID así:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id, slug FROM businesses;"'
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT * FROM schema_migrations;"'
```

Comprueba que aparece `mibarberia503` y que `004_seed_mibarberia503.sql` figura en `schema_migrations`. Usa el UUID obtenido en el siguiente paso; puede variar entre bases.

## 5. Verificar las rutas

```bash
BUSINESS_UUID='<UUID obtenido en el paso 4>'
curl -i http://localhost:3001/mibarberia503
curl -i "http://localhost:3001/negocio/$BUSINESS_UUID/agenda"
curl -i http://localhost:3000/health
```

Si el dashboard responde 504, comprueba primero que el API esté activo y que la configuración de CORS no haya cambiado.

El servidor de Next.js usa `API_URL=http://api:3000` para llegar al backend dentro de la red de Compose. El navegador usa `NEXT_PUBLIC_API_URL=http://localhost:3000`; no intercambies estas direcciones. Si modificas `NEXT_PUBLIC_API_URL`, reconstruye el portal.

## Webhook Stripe

La ruta registrada es `POST /webhooks/stripe`. En producción crea en [Stripe Workbench](https://dashboard.stripe.com/webhooks) un destino HTTPS `https://<api-render>/webhooks/stripe` para `payment_intent.succeeded` y configura su secreto de firma `whsec_...` como `STRIPE_WEBHOOK_SECRET` en el backend. Usa claves y webhook del mismo entorno. [Documentación oficial](https://docs.stripe.com/webhooks).

Para recibir eventos de prueba en Docker local, instala Stripe CLI y ejecuta:

```bash
stripe login
stripe listen --forward-to localhost:3000/webhooks/stripe
```

Copia el secreto que muestra ese listener a `STRIPE_WEBHOOK_SECRET` en `.env` y recarga el contenedor:

```bash
docker compose up -d --no-deps api
```

El secreto del listener es diferente del configurado en el Dashboard. Para verificar la transacción sin llamar a Stripe ni cobrar, instala las dependencias del backend y configura una **base de pruebas separada** en `TEST_DATABASE_URL`:

```bash
TEST_DATABASE_URL='postgresql://usuario:clave@localhost:5432/base_de_pruebas' \
  node --env-file-if-exists=.env --import tsx --test test/webhook-http.test.ts
```

La prueba inicia un API temporal y envía por HTTP a `/webhooks/stripe` un evento firmado con `STRIPE_WEBHOOK_SECRET` de `.env`, o un secreto de prueba si no está configurado. Crea y elimina un esquema propio; verifica la retención, el pago, los reintentos y el pago tardío. No envía eventos al API principal ni comprueba la entrega real desde Stripe.

## Despliegue en Render

1. Crea Render Postgres y un Web Service Node para el backend en la misma región. En el backend usa Root Directory vacío, Build Command `npm install && npm run build` y Start Command `npm start`. Configura `NODE_VERSION=22`, `DATABASE_URL` con la URL interna de la base, `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`. Render proporciona `PORT`; el backend escucha por defecto en `0.0.0.0` en producción.
2. En un servicio de pago, configura Pre-Deploy Command `npm run migrate:dist`. Si el plan no incluye predeploy, cambia el Start Command a `npm run migrate:dist && npm start`. Las migraciones son transaccionales y serializadas; `004_seed_mibarberia503.sql` agrega datos de ejemplo también en producción. Revísalos antes de activar el servicio.
3. Crea otro Web Service Node para el portal con Root Directory `booking-portal`, Build Command `npm install && npm run build` y Start Command `npm start`. Configura `NODE_VERSION=22`, `API_URL` y `NEXT_PUBLIC_API_URL` con la URL HTTPS pública del backend. `NEXT_PUBLIC_API_URL` debe estar presente en el build.
4. Comprueba `https://<api-render>/health` y el portal. Configura en Stripe el destino HTTPS y el secreto de su propio entorno.

La URL interna de Render Postgres funciona dentro de la misma región; no requiere añadir `ssl: { rejectUnauthorized: false }`. Las conexiones externas requieren TLS. Actualmente CORS refleja cualquier origen: acuerda una lista de orígenes para producción; los permisos del backend siguen siendo obligatorios. Stripe Elements no está integrado en el frontend real.

Referencias: [servicios web de Render](https://render.com/docs/web-services), [migraciones y predeploy](https://render.com/docs/deploys) y [conexión PostgreSQL](https://render.com/docs/postgresql-creating-connecting).
