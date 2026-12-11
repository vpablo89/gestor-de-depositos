# Depósito Norte

Aplicación web en TypeScript (Next.js) para administrar un depósito con racks, estanterías, stock, entradas/salidas, roles y métricas. Lista para desplegar en Vercel o publicar desde Cursor.

## Qué incluye

- **2 racks** (Este y Oeste): 16 posiciones × 3 niveles (piso, 2do, 3er). Cada celda es un pallet con uno o más productos.
- **2 estanterías estándar** con alto, ancho y cantidad de niveles personalizables.
- **3 estanterías aéreas** con largo y ancho personalizables.
- **Stock, entradas y salidas** con registro de producto, fecha, ubicación y persona a cargo.
- **Roles**: administrador, propietario, responsable del almacén, operario y modo solo lectura.
- **Inventario por QR** con fotos, medidas/peso, detalles físicos y etiquetas ES/EN.
- **Métricas** con rango de fechas, totales mensuales, promedios, top/bottom de salidas y avisos de vencimiento.

## Cómo correr en local

```bash
npm install
npm run dev
```

Abrí [http://127.0.0.1:3457](http://127.0.0.1:3457). Sin `DATABASE_URL` usa PGlite local (carpeta `.pglite/`) y carga datos de ejemplo.

## Despliegue

- **Vercel**: conectá el repo, framework Next.js. Para persistencia compartida necesitás Postgres (`DATABASE_URL`).
- **Cursor publish-app**: el proyecto declara Postgres en `cursor-app.json`. En el publish se crea la base y se aplican las migraciones en el build.

## Roles

La app no implementa login propio: en hosting privado/equipo de Cursor usa la identidad firmada del visitante. Los roles de almacén viven en la tabla `app_roles`. Sin rol asignado (o visitante), la interfaz queda en solo lectura.

## Scripts

| Comando        | Descripción                                      |
|----------------|--------------------------------------------------|
| `npm run dev`  | Servidor de desarrollo en `127.0.0.1:3457`       |
| `npm run build`| Build de Next.js + migraciones si hay Postgres   |
| `npm start`    | Servidor de producción                           |
