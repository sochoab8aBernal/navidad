# 🎄 Amigo Secreto Navideño

App web (optimizada para celular) para hacer el sorteo de amigo secreto:

1. Cada persona entra, escribe su **nombre** y **qué quiere de navidad** (presupuesto **$50.000 COP**).
2. Gira la **esfera mágica 3D** y le sale alguien al azar.
3. Quien ya salió no puede volver a salir (aparece tachado en el listado) y nadie se saca a sí mismo.
4. En `/admin` hay un panel para ver quién le regala a quién, deshacer sorteos, eliminar personas y exportar a CSV.

## Probar en tu computador

```bash
npm install
npm run dev
```

- App: http://localhost:3000
- Panel: http://localhost:3000/admin (contraseña local: `navidad2026`)

En local los datos se guardan en memoria (se borran al reiniciar el servidor).

## Publicar gratis en Vercel

1. Sube esta carpeta a un repositorio de GitHub.
2. En [vercel.com](https://vercel.com) → **Add New → Project** → importa el repositorio → **Deploy**.
3. Base de datos gratis: en el proyecto de Vercel ve a **Storage → Create Database → Upstash for Redis** (plan **Free**) y conéctala al proyecto. Vercel agrega solo las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
4. En **Settings → Environment Variables** agrega `ADMIN_PASSWORD` con la contraseña que quieras para el panel.
5. Ve a **Deployments → ⋯ → Redeploy** para que tome las variables.

Listo: comparte el enlace `https://tu-proyecto.vercel.app` y entra al panel en `https://tu-proyecto.vercel.app/admin`.

## Cambiar el presupuesto o el título

Edita `lib/config.ts`.
