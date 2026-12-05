# Pruebas del prototipo — Comercial Nova

Documento de evidencias del prototipo: qué se probó, cómo se reproduce y qué resultados se
obtuvieron. Incluye pruebas automatizadas e2e contra PostgreSQL real y el recorrido manual de la
interfaz.

- **Fecha de ejecución:** 30 de noviembre de 2026.
- **Entorno:** macOS (Apple Silicon), Node.js 26.0.0, PostgreSQL 16.16, npm 11.12.1.
- **Backend:** NestJS 11, `pg` (SQL explícito), Jest + Supertest.
- **Base de pruebas:** `comercial_nova_test` (se crea y resetea sola).
- **Comando principal:** `node e2e/test-e2e.mjs` desde la raíz; inicia PostgreSQL e2e aislado en Docker.

---

## 1. Preparación

```bash
# PostgreSQL de desarrollo opcional (`docker compose --profile development up -d db` desde la raíz)
brew services start postgresql@16

# Backend
cd backend
npm install
npm run db:setup       # esquema + datos demo sin borrar ventas ni tablas (BD de desarrollo)

# Frontend (en otra terminal)
cd ../frontend
npm install
npm run dev            # http://localhost:5173
```

Desde otra terminal, en la raíz del repositorio, ejecutar la suite e2e (requiere Docker Compose):

```bash
node e2e/test-e2e.mjs
```

Credenciales demo:

| Rol             | Usuario    | Contraseña    |
| --------------- | ---------- | ------------- |
| `ADMINISTRADOR` | `admin`    | `admin123`    |
| `OPERARIO`      | `operario` | `operario123` |

Productos demo relevantes:

| SKU       | Producto                 | Stock inicial |
| --------- | ------------------------ | ------------- |
| `NOVA-001`| Notebook Nova Air 14"    | 12            |
| `NOVA-007`| Hub USB-C Nova Link 7 en 1 | 9           |
| `NOVA-008`| SSD NVMe Nova Drive 1 TB | 7             |
| `NOVA-009`| Cargador GaN Nova Charge 65 W | 0 (agotado) |

---

## 2. Resumen de resultados

| # | Caso                                        | Endpoint(s)                          | Resultado esperado                                  | Resultado |
|---|---------------------------------------------|--------------------------------------|-----------------------------------------------------|-----------|
| 1 | Login de ambos roles                        | `POST /api/auth/login`, `GET /api/auth/me` | JWT válido y rol correcto                     | ✅        |
| 2 | Venta válida con y sin flete (2 pruebas)    | `POST /api/sales`                    | 201, stock −2, versión +1, IVA 15%, flete opcional  | ✅        |
| 3 | Venta inválida por falta de stock           | `POST /api/sales`                    | 409 `STOCK_INSUFICIENTE`, stock y ventas intactos   | ✅        |
| 4 | Conflicto por edición simultánea            | `PATCH /api/products/:id`            | 409 `CONFLICTO_DE_VERSION` con producto actual      | ✅        |
| 5 | Restricción de acceso por rol               | `POST /api/products`, `GET /api/sales` | 403 para `OPERARIO`; 201 para `ADMINISTRADOR`     | ✅        |
| 6 | 20 vendedores compitiendo por última unidad | `POST /api/sales` × 20 en paralelo   | 1 × 201 y 19 × 409; stock final 0; 1 venta          | ✅        |

Salida real de la suite:

```text
> comercial-nova-backend@1.0.0 test:e2e
> jest --config test/jest-e2e.json --runInBand

Tablas vaciadas para un estado limpio.
Datos demo listos: admin/admin123 (ADMINISTRADOR), operario/operario123 (OPERARIO) y 10 productos.
PASS test/prototype.e2e-spec.ts
  Comercial Nova - recorrido del prototipo (e2e)
    ✓ autentica a los dos roles con su perfil correcto (127 ms)
    ✓ VENTA VÁLIDA: descuenta stock, sube versión y registra la venta (22 ms)
    ✓ VENTA SIN FLETE: el despacho es opcional y solo se aplica IVA a productos (14 ms)
    ✓ VENTA INVÁLIDA: rechaza por stock insuficiente sin tocar stock ni ventas (17 ms)
    ✓ CONFLICTO DE EDICIÓN: la segunda escritura con versión vieja recibe 409 (14 ms)
    ✓ RESTRICCIÓN POR ROL: OPERARIO no crea productos ni consulta ventas (11 ms)
    ✓ 20 VENDEDORES POR LA ÚLTIMA UNIDAD: solo una venta gana (54 ms)

Test Suites: 1 passed, 1 total
Tests:       7 passed, 7 total
Snapshots:   0 total
Time:        1.039 s
Ran all test suites.
```

> Las pruebas usan `comercial_nova_test`. El `globalSetup` crea la base si no existe, aplica el
> esquema, trunca tablas y vuelve a sembrar usuarios/productos. El reset de pruebas está limitado
> a bases `_test`/`_dev` y requiere una autorización explícita que el propio runner configura.
> No modifica la base de desarrollo.

---

## 3. Caso 1 — Autenticación y roles

**Solicitud**

```http
POST /api/auth/login
Content-Type: application/json

{ "username": "admin", "password": "admin123" }
```

**Respuesta (resumen)**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "…",
    "username": "admin",
    "fullName": "Ana Torres",
    "role": "ADMINISTRADOR"
  }
}
```

`GET /api/auth/me` con `Authorization: Bearer <token>` devuelve el perfil vigente. El login de
`operario` devuelve `role: "OPERARIO"`. Las contraseñas se guardan con bcrypt; el JWT incluye
`sub`, `username`, `fullName` y `role`.

![Pantalla de login con acceso rápido por rol](evidencias/01-login.png)

---

## 4. Caso 2 — Venta válida (descuenta stock y registra venta)

**Precondición:** `NOVA-001` con stock 12 y versión 1.

```http
POST /api/sales
Authorization: Bearer <token OPERARIO>
Content-Type: application/json

{
  "customerName": "Cliente de prueba",
  "items": [{ "productId": "<uuid NOVA-001>", "quantity": 2 }]
}
```

**Respuesta:** `201 Created`

```json
{
  "id": "…",
  "customerName": "Cliente de prueba",
  "subtotal": 1798,
  "shippingAmount": 25,
  "taxRate": 15,
  "taxAmount": 273.45,
  "total": 2096.45,
  "status": "COMPLETADA",
  "seller": { "fullName": "Luis Mera", "username": "operario" },
  "items": [
    {
      "productName": "Notebook Nova Air 14\"",
      "quantity": 2,
      "unitPrice": 899,
      "subtotal": 1798
    }
  ]
}
```

**Verificación posterior**

| Dato                         | Antes | Después |
| ---------------------------- | ----- | ------- |
| Stock `NOVA-001`             | 12    | **10**  |
| Versión `NOVA-001`           | 1     | **2**   |
| Subtotal (2 × $899)          | —     | **$1.798,00** |
| Despacho / flete             | —     | **$25,00** |
| IVA 15% (sobre $1.823)       | —     | **$273,45** |
| Total                        | —     | **$2.096,45** |
| Venta visible en `GET /api/sales` | — | **Sí**, con 2 unidades |

La venta y el descuento de stock ocurren en la misma transacción; la respuesta incluye el folio y
el vendedor autenticado. El frontend muestra el ticket con estado `PAGADO` y el stock actualizado.

El **despacho/flete es manual y opcional**: si el cliente retira en tienda se deja en `0` y el total
es `$2.067,70` (subtotal + IVA de productos). La suite automatizada cubre ambas variantes:
`VENTA VÁLIDA` con flete y `VENTA SIN FLETE` con `shippingAmount: 0`.

![Carrito con dos unidades y total](evidencias/02-pos-carrito.png)

![Confirmación de venta registrada](evidencias/03-pos-venta-ok.png)

---

## 5. Caso 3 — Venta inválida por falta de stock

**Precondición:** `NOVA-009` (Cargador GaN Nova Charge 65 W) con stock 0.

```http
POST /api/sales
Authorization: Bearer <token OPERARIO>
Content-Type: application/json

{ "items": [{ "productId": "<uuid NOVA-009>", "quantity": 1 }] }
```

**Respuesta:** `409 Conflict`

```json
{
  "statusCode": 409,
  "code": "STOCK_INSUFICIENTE",
  "message": "Stock insuficiente para Cargador GaN Nova Charge 65 W: pediste 1 y hay 0. No se registró la venta ni se descontó stock.",
  "details": [
    {
      "productId": "…",
      "productName": "Cargador GaN Nova Charge 65 W",
      "requested": 1,
      "available": 0
    }
  ]
}
```

**Verificación posterior:** el stock sigue en 0, la versión sigue en 1 y el número de ventas no
cambia. La transacción hace `ROLLBACK` antes de insertar la venta.

En la UI, si el stock cambió mientras el ticket estaba abierto, el banner muestra el faltante y el
catálogo se refresca automáticamente. La captura reproduce el mismo mecanismo con el SSD
`NOVA-008`: otro vendedor agotó sus 7 unidades mientras el ticket estaba abierto.

![Venta rechazada por stock insuficiente en el POS](evidencias/04-pos-sin-stock.png)

---

## 6. Caso 4 — Conflicto por edición simultánea (optimistic locking)

Dos administradores leen el mismo producto (versión 1). El primero guarda y la versión pasa a 2.
El segundo intenta guardar con la versión vieja.

```http
PATCH /api/products/<uuid>
Authorization: Bearer <token ADMINISTRADOR>
Content-Type: application/json

{ "name": "Notebook Nova Air 14\" (editado por Ana)", "version": 1 }
```

**Primera edición:** `200 OK`, `version: 2`.

```http
PATCH /api/products/<uuid>
Authorization: Bearer <token ADMINISTRADOR>
Content-Type: application/json

{ "name": "Notebook Nova Air 14\" (editado por Luis)", "version": 1 }
```

**Segunda edición:** `409 Conflict`

```json
{
  "statusCode": 409,
  "code": "CONFLICTO_DE_VERSION",
  "message": "Otro usuario modificó este producto mientras lo editabas. Revisa los datos actuales y vuelve a guardar.",
  "currentProduct": {
    "id": "…",
    "name": "Notebook Nova Air 14\" (editado por Ana)",
    "version": 2,
    "price": 899,
    "stock": 12
  }
}
```

**Verificación posterior:** el nombre queda con la edición de Ana y la versión en 2. La UI muestra
el panel “Otro usuario guardó cambios”, con la versión vigente, y permite recargar o guardar sobre
la versión actual. En la captura, el modal estaba abierto en v2, Ana guardó la v3 y la edición de
Luis quedó a la espera de decisión.

SQL que implementa el control:

```sql
UPDATE products
SET name = COALESCE($4, name), ..., version = version + 1, updated_at = now()
WHERE id = $1 AND version = $2
RETURNING ...;
```

Si `rowCount = 0`, se consulta el producto y se responde 409 con `currentProduct`.

![Panel de conflicto de versión en el catálogo](evidencias/06-admin-conflicto-version.png)

---

## 7. Caso 5 — Restricción de acceso por rol

Con token de `OPERARIO`:

| Solicitud                          | Resultado | Detalle                                  |
| ---------------------------------- | --------- | ---------------------------------------- |
| `POST /api/products`               | **403**   | “Tu rol OPERARIO no puede ejecutar esta acción. Requiere: ADMINISTRADOR.” |
| `GET /api/sales`                   | **403**   | El listado de ventas es exclusivo de administración. |
| `POST /api/sales`                  | **201**   | Permitido: es la operación del mostrador. |
| `GET /api/products`                | **200**   | Permitido: consulta de disponibilidad.    |

Con token de `ADMINISTRADOR`, `POST /api/products` responde `201`.

La UI también redirige: un `OPERARIO` que abre `/admin/productos` vuelve a `/pos`; un usuario sin
sesión vuelve a `/login`. La autorización real vive en el backend (`JwtAuthGuard` +
`RolesGuard`), por lo que una app móvil u otra herramienta no puede saltarse la restricción.

---

## 8. Caso 6 — 20 vendedores compitiendo por la última unidad

**Preparación:** `NOVA-007` (Hub USB-C Nova Link 7 en 1) con stock 1.

Se disparan 20 solicitudes concurrentes con `Promise.all`, todas con el mismo token de operario y
cantidad 1:

```ts
const attempts = Array.from({ length: 20 }, (_, index) =>
  api()
    .post('/api/sales')
    .set('Authorization', `Bearer ${operarioToken}`)
    .send({
      customerName: `Vendedor ${index + 1}`,
      items: [{ productId: product.id, quantity: 1 }],
    }),
);

const responses = await Promise.all(attempts);
const successes = responses.filter((response) => response.status === 201);
const conflicts = responses.filter((response) => response.status === 409);
```

**Resultado**

| Métrica                        | Valor |
| ------------------------------ | ----- |
| Respuestas `201`               | **1** |
| Respuestas `409`               | **19** |
| Código de las 19 rechazadas    | `STOCK_INSUFICIENTE` |
| Stock final `NOVA-007`         | **0** |
| Versión final                  | **2** |
| Ventas registradas para el producto | **1** (cantidad 1) |

**Por qué funciona:** la transacción bloquea la fila con `SELECT … FOR UPDATE` antes de validar.
El primer vendedor descuenta y confirma; los demás esperan el lock, leen el stock ya en 0 y hacen
`ROLLBACK`. No hay ventana entre “verificar” y “descontar” porque ambas acciones están dentro de la
misma transacción y la fila permanece bloqueada. El `ORDER BY id` en el bloqueo evita deadlocks
cuando una venta incluye varios productos.

---

## 9. Recorrido manual de la interfaz

1. **Login:** entrar con el botón “Entrar como operario”. El selector rápido evita escribir
   credenciales en la demo.
2. **POS:** buscar por nombre/SKU, tocar tarjetas para agregar al ticket, ajustar cantidades con
   `−`/`+`, escribir el cliente, ingresar manualmente el despacho/flete si aplica (opcional) y
   pulsar **Registrar venta**. El ticket calcula subtotal + flete + IVA 15% y el total.
3. **Éxito:** el ticket muestra folio, total y “el stock ya está descontado”; el catálogo refresca
   el stock y la versión.
4. **Falta de stock:** el producto agotado aparece rayado y deshabilitado. Si el stock cambia
   mientras el ticket está abierto, la venta se rechaza con un banner claro y sin alterar el stock.
5. **Administración → Catálogo:** buscar, crear producto y editar. Cada edición incrementa la
   versión visible (`v1`, `v2`, …).
6. **Conflicto:** con el modal abierto, guardar el mismo producto desde otra sesión; al guardar se
   muestra el panel de conflicto y las dos alternativas de resolución.
7. **Administración → Ventas:** totales del período, vendedor, cliente, artículos y detalle
   expandible por folio, con desglose de subtotal, despacho/flete e IVA 15%. El botón
   **Nueva venta** y la pestaña **Mostrador** abren el POS para cobrar; la pestaña Ventas funciona
   como historial.
8. **Rol:** abrir `/admin/productos` como operario redirige a `/pos`.

![Catálogo administrativo con versiones y stock](evidencias/05-admin-catalogo.png)

![Listado de ventas con detalle expandido](evidencias/07-admin-ventas.png)

Diseño responsive (móvil):

| POS móvil | Catálogo móvil |
| --- | --- |
| ![POS en móvil](evidencias/08-mobile-pos.png) | ![Catálogo en móvil](evidencias/09-mobile-admin.png) |

---

## 10. Reproducción manual con curl

```bash
API=http://localhost:3000/api

# 1. Login
TOKEN=$(curl -s -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin123"}' | jq -r .accessToken)

# 2. Producto
PRODUCT=$(curl -s "$API/products?search=NOVA-001" -H "Authorization: Bearer $TOKEN" | jq -r '.[0].id')

# 3. Venta válida (usa un token de operario en la vida real)
curl -s -X POST "$API/sales" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"items\":[{\"productId\":\"$PRODUCT\",\"quantity\":2}]}" | jq

# 4. Conflicto: leer versión, editar y reintentar con la versión vieja
curl -s -X PATCH "$API/products/$PRODUCT" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Notebook editada","version":1}' | jq
```

> `jq` es opcional; se usa solo para extraer valores en los ejemplos.

---

## 11. Checklist de aceptación

- [x] Login por rol y sesión JWT.
- [x] `OPERARIO`: consulta de productos y registro de ventas sin pantallas intermedias.
- [x] `ADMINISTRADOR`: catálogo, precios, stock y consulta de ventas.
- [x] Venta válida descuenta stock y registra venta.
- [x] Venta sin stock rechazada limpiamente, sin cambios en stock ni ventas.
- [x] Edición simultánea detectada con `version` y manejada en la UI.
- [x] Restricción de rol aplicada en el backend y reflejada en la UI.
- [x] IVA 15% calculado sobre productos + despacho y visible en el ticket.
- [x] Despacho/flete manual y opcional, sumado al total cuando tiene valor.
- [x] 20 ventas concurrentes: exactamente una gana.
- [x] Pruebas automatizadas ejecutables con `npm run test:e2e`.
- [x] API documentada con Swagger y reutilizable por una app móvil.
