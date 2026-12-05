# Comercial Nova

Prototipo funcional de una tienda de tecnología con cliente ligero: punto de venta rápido para
`OPERARIO`, administración de catálogo/stock/ventas para `ADMINISTRADOR`, y una API REST única
reutilizable por una futura app móvil.

- **Backend:** NestJS + TypeScript + PostgreSQL (`pg` con SQL explícito, sin ORM).
- **Frontend:** React 19 + Vite + TypeScript (SPA desacoplada, consume la API por HTTP).
- **Base de datos:** PostgreSQL 16 con esquema, datos demo y pruebas e2e reales.
- **Seguridad:** JWT Bearer, contraseñas con bcrypt y guard de roles en cada endpoint.

---

## 1. Estructura

```
.
├── backend/
│   ├── src/
│   │   ├── auth/            # login JWT, perfil, DTO
│   │   ├── products/        # catálogo, CRUD, optimistic locking
│   │   ├── sales/           # venta transaccional, listado
│   │   ├── database/        # pool pg + helper withTransaction
│   │   └── common/          # guards, decoradores, tipos
│   ├── sql/schema.sql       # esquema SQL
│   ├── scripts/setup-db.ts  # crea BD, aplica esquema y seed demo
│   ├── test/                # pruebas e2e con Jest + Supertest
│   └── .env                 # configuración local del prototipo
├── frontend/
│   └── src/
│       ├── api/             # cliente REST y tipos compartidos
│       ├── auth/            # sesión, rutas protegidas por rol
│       ├── components/      # ticket, header, modal, badges
│       └── pages/           # login, POS, catálogo, ventas
├── docs/
│   ├── PRUEBAS_PROTOTIPO.md # evidencias y recorrido de pruebas
│   ├── decisiones/          # decisiones de diseño y arquitectura de solución
│   └── evidencias/          # capturas de pantalla
├── docker-compose.yml       # PostgreSQL opcional vía Docker
└── README.md
```

---

## 2. Puesta en marcha

### Requisitos

- Node.js 20+ (probado con Node 26).
- PostgreSQL 16 (local o Docker).
- npm 10+.

### 2.1 Base de datos

**Opción A — Docker (recomendada si ya usas Docker):**

```bash
docker compose --profile development up -d db
```

El Compose raíz es solo para desarrollo local; publica PostgreSQL en `127.0.0.1`, no en la red.
No reutilices sus credenciales en producción.

La suite e2e utiliza otro perfil, sin volumen persistente, puerto `5433` por defecto y proyecto
Compose único por ejecución. Desde la raíz, después de instalar las dependencias del backend:

```bash
node e2e/test-e2e.mjs
```

Requiere Docker Compose disponible. El runner inicia y elimina su propia base de pruebas; no
detiene ni limpia la base de desarrollo.

**Opción B — PostgreSQL instalado localmente (Homebrew en macOS):**

```bash
brew install postgresql@16
brew services start postgresql@16
psql -d postgres -c "CREATE ROLE nova LOGIN PASSWORD 'nova' CREATEDB;"
createdb -O nova comercial_nova
```

> La conexión por defecto es `postgres://nova:nova@localhost:5432/comercial_nova`.
> Si usas otras credenciales, edita `backend/.env`. Usa solo una de las dos opciones para evitar
> conflictos en el puerto `5432`.

### 2.2 Backend

Antes de iniciar, crea `backend/.env` copiando `backend/.env.example` y sustituye `JWT_SECRET`
por un secreto aleatorio generado criptográficamente de al menos 32 bytes. El valor de ejemplo
se rechaza en producción.

Antes de preparar la base demo, declara explícitamente el entorno local:

```powershell
$env:NODE_ENV = 'development'
```

En macOS/Linux, usa `export NODE_ENV=development`. Los scripts `db:setup`, `db:seed` y `db:reset`
solo se permiten con `NODE_ENV=development` o `NODE_ENV=test`; nunca ejecutarlos en producción.

```bash
cd backend
npm install
npm run db:setup   # crea la BD si falta, aplica schema.sql y agrega/actualiza datos demo
npm run start:dev  # API en http://localhost:3000/api
```

- Swagger: <http://localhost:3000/api/docs>
- Health: <http://localhost:3000/api/health>
- `db:setup` no borra tablas ni ventas. `db:seed` agrega/actualiza los usuarios y productos demo;
  no debe ejecutarse en producción.
- El reset destructivo está separado: configura una URL de desarrollo/pruebas terminada en
  `_dev` o `_test`, define `ALLOW_DESTRUCTIVE_DB_RESET=true` y ejecuta `npm run db:reset`.
  En PowerShell define `$env:ALLOW_DESTRUCTIVE_DB_RESET = 'true'`; en macOS/Linux usa
  `export ALLOW_DESTRUCTIVE_DB_RESET=true`. El script rechaza entornos ausentes o no permitidos,
  y cualquier base sin sufijo permitido.
- En producción se requieren `DATABASE_URL`, `JWT_SECRET` y `CORS_ORIGIN` externos; CORS solo
  acepta orígenes HTTPS explícitos, Swagger se deshabilita y la API no usa credenciales locales
  de reserva. TLS, DNS, red privada y retención de logs dependen de la plataforma de despliegue.

### 2.3 Frontend

En otra terminal:

```bash
cd frontend
npm install
npm run dev        # SPA en http://localhost:5173
```

Producción local: `npm run build` y `npm run preview` (CORS ya contempla el puerto 4173).

Si `VITE_API_URL` no está definido o la API no responde al abrir la SPA, se inicia el modo demo
local. El catálogo, los cambios de stock y las ventas se guardan en `localStorage`; la sesión
demo permanece en `sessionStorage` y termina al cerrar la pestaña. El aviso superior identifica
este modo y permite restablecer sus datos. Es una simulación sin autenticación real, sincronización
entre dispositivos, respaldo ni garantías de transacción/concurrencia: no uses datos personales o
ventas reales. Con `VITE_API_URL` configurada y una API saludable al iniciar, el frontend usa el
backend; un fallo posterior se muestra como error y no cambia silenciosamente a datos locales.
`VITE_DEMO_MODE=true` fuerza el demo, incluso si hay una URL de API configurada.

### 2.4 Usuarios demo

| Rol             | Usuario    | Contraseña    |
| --------------- | ---------- | ------------- |
| `ADMINISTRADOR` | `admin`    | `admin123`    |
| `OPERARIO`      | `operario` | `operario123` |

El login incluye dos botones de acceso rápido por rol, además del formulario manual.
Ambos roles pueden cobrar desde **Mostrador**. El `ADMINISTRADOR` además consulta el historial en
**Ventas**, donde el botón **Nueva venta** abre directamente el POS.

---

## 3. Endpoints

| Método | Ruta                 | Rol requerido              | Descripción                                      |
| ------ | -------------------- | -------------------------- | ------------------------------------------------ |
| POST   | `/api/auth/login`    | público                    | Login, devuelve JWT y perfil                     |
| GET    | `/api/auth/me`       | autenticado                | Perfil de la sesión                              |
| GET    | `/api/products`      | autenticado                | Lista/busca productos (`?search=`, `?active=`)   |
| GET    | `/api/products/:id`  | autenticado                | Detalle de producto                              |
| POST   | `/api/products`      | `ADMINISTRADOR`            | Crear producto                                   |
| PATCH  | `/api/products/:id`  | `ADMINISTRADOR`            | Editar con `version` (optimistic locking)        |
| POST   | `/api/sales`         | `ADMINISTRADOR`/`OPERARIO` | Registrar venta (IVA 15% + flete opcional)       |
| GET    | `/api/sales`         | `ADMINISTRADOR`            | Listar ventas con detalle y vendedor             |
| GET    | `/api/health`        | público                    | Estado del servicio                              |

Errores de negocio relevantes:

- `409 STOCK_INSUFICIENTE`: la venta no se registra ni se descuenta stock.
- `409 CONFLICTO_DE_VERSION`: otro usuario modificó el producto; incluye `currentProduct`.
- `403`: el rol autenticado no puede ejecutar la acción.
- `409 SKU_DUPLICADO`: SKU repetido al crear/editar.

---

## 4. Cómo se protege el stock y la concurrencia

### Venta atómica (anti-sobreventa)

`POST /api/sales` ejecuta una única transacción SQL:

```sql
BEGIN;

SELECT id, name, price, stock
FROM products
WHERE id = ANY($1::uuid[]) AND active = true
ORDER BY id
FOR UPDATE;                     -- bloquea filas, orden determinista anti-deadlock

-- validación de stock en memoria; si falta, ROLLBACK y 409
INSERT INTO sales (...) VALUES (...);
INSERT INTO sale_items (...) VALUES (...);
UPDATE products
SET stock = stock - $qty, version = version + 1, updated_at = now()
WHERE id = $id AND stock >= $qty;

COMMIT;
```

- `FOR UPDATE` serializa las ventas que compiten por la misma fila.
- La condición `stock >= $qty` es una segunda barrera defensiva.
- Cualquier error hace `ROLLBACK`: no queda venta a medias ni stock descontado.
- Los ítems duplicados del mismo producto se consolidan antes de entrar a la transacción.

### IVA y despacho/flete

- Los precios del catálogo son **netos** (sin IVA).
- El IVA es del **15%** y se calcula sobre `subtotal de productos + despacho/flete`.
- El **despacho/flete es manual y opcional**: se escribe en el POS, se guarda en
  `sales.shipping_amount` y se suma al total solo cuando tiene valor (si el cliente retira en
  tienda se deja en `0`).
- La venta guarda `subtotal`, `tax_rate`, `tax_amount`, `shipping_amount` y `total` para que el
  ticket y el historial muestren el desglose completo.

### Edición concurrente (optimistic locking)

Cada producto tiene `version`. El cliente envía la versión que leyó:

```sql
UPDATE products
SET ..., version = version + 1, updated_at = now()
WHERE id = $1 AND version = $2
RETURNING ...;
```

Si `rowCount = 0`, la API responde `409 CONFLICTO_DE_VERSION` con el producto actual. La UI muestra
un panel de conflicto con la versión vigente y permite recargar o guardar sobre la versión nueva.

---

## 5. Pruebas

```bash
cd backend
npm run test:e2e
```

Cubre: login por rol, venta válida, venta sin stock, conflicto de versión, restricción por rol y
**20 ventas concurrentes por la última unidad**, además de una venta con flete y otra sin flete
para validar el IVA 15%. Usa la base `comercial_nova_test`, que se crea y resetea automáticamente;
no toca los datos de desarrollo.

Evidencias completas, salida real y capturas: [`docs/PRUEBAS_PROTOTIPO.md`](docs/PRUEBAS_PROTOTIPO.md).

Para iniciar un PostgreSQL de prueba aislado en Docker, ejecutar la suite y retirar el contenedor
al finalizar:

```bash
node e2e/test-e2e.mjs
```

Requiere Docker Compose y dependencias del backend instaladas (`cd backend && npm ci`). El puerto
predeterminado es `5433`; se puede cambiar con `NOVA_TEST_DB_PORT`. El contenedor solo publica en
localhost y no persiste datos.

---

## 6. Reutilización para la app móvil

La SPA no tiene lógica de negocio privilegiada: todo pasa por la misma API REST documentada.

- Autenticación estándar: `Authorization: Bearer <JWT>`.
- Respuestas JSON con nombres estables (`id`, `price`, `stock`, `version`, `items`, etc.).
- Swagger en `/api/docs` sirve como contrato para generar el cliente móvil.
- CORS configurable por variable `CORS_ORIGIN`.
- La app móvil solo implementa vistas; stock, roles y transacciones viven en el backend.

La arquitectura implementada y las decisiones aceptadas sobre las diferencias frente al stack
planeado están en [`docs/decisiones/arquitectura.puml`](docs/decisiones/arquitectura.puml) y
[`docs/decisiones/ADR-001-stack-implementado.md`](docs/decisiones/ADR-001-stack-implementado.md).
El contrato OpenAPI versionado está en [`docs/openapi.yaml`](docs/openapi.yaml); Swagger sigue
disponible en ejecución en `/api/docs`.

---

## 7. Pasos para sustentación del prototipo (modo demo)

1. **Mostrador (operario):** iniciar sesión con acceso rápido, buscar, agregar, cobrar. Mostrar que
   el stock baja y la venta aparece en administración.
2. **Venta sin stock:** intentar vender un producto agotado o simular que otro vendedor consumió la
   última unidad; la API responde `409` y el stock no cambia.
3. **Conflicto de edición:** abrir el mismo producto en dos pestañas, guardar en la primera y luego
   en la segunda. La segunda recibe `409 CONFLICTO_DE_VERSION`; la UI ofrece recargar o guardar
   sobre la versión vigente.
4. **Restricción por rol:** con sesión `OPERARIO`, abrir `/admin/productos` (redirige) o llamar
   `POST /api/products` (403). El backend es la autoridad, no solo la UI.
5. **20 vendedores por la última unidad:** explicar `SELECT ... FOR UPDATE` + `stock >= qty` +
   transacción. La fila se bloquea; el primero descuenta a 0 y los demás hacen rollback con 409.
   La prueba e2e demuestra exactamente `1 × 201` y `19 × 409`.
6. **Móvil:** mostrar Swagger y recordar que la app móvil consumiría los mismos endpoints con el
   mismo JWT; no se duplica la lógica de stock ni de permisos.

---

## 8. Alcance del prototipo

Incluido: roles, login JWT, catálogo, precios/stock, venta transaccional, IVA 15%,
despacho/flete opcional, listado de ventas, optimistic locking, validaciones, pruebas e2e y UI
responsive.

Fuera de alcance (siguiente iteración): refresh tokens, recuperación de contraseña, auditoría
completa de movimientos, facturación electrónica, retenciones, pagos y despliegue con HTTPS.
