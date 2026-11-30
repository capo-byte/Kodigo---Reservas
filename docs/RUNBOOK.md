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

La imagen de producción ya incluye el ejecutor compilado. No necesita instalar `tsx` en el contenedor.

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
