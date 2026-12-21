# Mi Depósito

Aplicación web en TypeScript (Next.js) para administrar un depósito con racks, estanterías, stock, entradas/salidas, roles y métricas.

## Qué incluye

- **2 racks** (Este y Oeste): 16 posiciones × 3 niveles (piso, 2do, 3er). Cada celda es un pallet con uno o más productos.
- **2 estanterías estándar** con alto, ancho y cantidad de niveles personalizables.
- **3 estanterías aéreas** con largo y ancho personalizables.
- **Stock, entradas y salidas** con registro de producto, fecha, ubicación y persona a cargo.
- **Roles**: administrador, propietario, responsable del almacén, operario y modo solo lectura.
- **Inventario por QR** con fotos, medidas/peso, detalles físicos y etiquetas ES/EN.
- **Métricas** con rango de fechas, totales mensuales, promedios, top/bottom de salidas y avisos de vencimiento.

## Cómo correr en local

Requisitos: Node.js 20+ y npm.

```bash
git clone https://github.com/<tu-usuario>/gestor-de-depositos.git
cd gestor-de-depositos
npm install
npm run dev
```

Abrí [http://127.0.0.1:3457](http://127.0.0.1:3457). Sin `DATABASE_URL` usa PGlite local (carpeta `.pglite/`) y carga datos de ejemplo.

## Publicar en GitHub (para Vercel e IDE)

El código vive hoy en Origin (`pablo-vera/gestor-de-depositos`). Para tenerlo en GitHub:

1. Creá un repositorio vacío en GitHub (sin README ni `.gitignore`): por ejemplo `gestor-de-depositos`.
2. En tu PC (Cursor Desktop, PowerShell o WSL), cloná Origin y empujá a GitHub:

```bash
# Una vez: autenticá Origin en tu máquina
# https://origin.cursor.com — o desde Cursor: origin auth login && origin auth setup-git

git clone https://origin.cursor.com/pablo-vera/gestor-de-depositos.git
cd gestor-de-depositos
git remote add github https://github.com/<tu-usuario>/gestor-de-depositos.git
git push -u github main
```

Después podés abrir esa carpeta en Cursor o VS Code y trabajar contra el remoto de GitHub.

## Despliegue en Vercel

1. En [vercel.com](https://vercel.com) → **Add New Project** → importá el repo de GitHub.
2. Framework: **Next.js** (detectado solo). Build: `npm run build`.
3. Agregá la variable de entorno **`DATABASE_URL`** con una connection string de Postgres (Vercel Postgres, Neon, Supabase, etc.).
4. Deploy. En el build se corren las migraciones (`scripts/migrate.mjs`).

Sin `DATABASE_URL` el build puede usar PGlite, pero en Vercel lo persistente requiere Postgres.

## Roles e inicio de sesión

La app tiene login propio con email y contraseña. En producción (Vercel) usa Postgres mediante `DATABASE_URL`. Al arrancar, si todavía no existe, se crea el administrador inicial y ese usuario puede crear más usuarios y asignar roles desde **Usuarios**.

Los roles de almacén viven en `app_users` y se sincronizan con `app_roles`. Sin sesión, la interfaz pide iniciar sesión.

## Scripts

| Comando        | Descripción                                      |
|----------------|--------------------------------------------------|
| `npm run dev`  | Servidor de desarrollo en `127.0.0.1:3457`       |
| `npm run build`| Build de Next.js + migraciones si hay Postgres   |
| `npm start`    | Servidor de producción                           |
