import { createHash, timingSafeEqual } from "node:crypto";

const DEV_PASSWORD = "navidad2026";

function expectedPassword() {
  const fromEnv = process.env.ADMIN_PASSWORD;
  if (fromEnv) return fromEnv;
  return process.env.NODE_ENV === "production" ? null : DEV_PASSWORD;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

export function checkAdmin(request: Request): { ok: true } | { ok: false; status: number; error: string } {
  const expected = expectedPassword();
  if (!expected) {
    return { ok: false, status: 500, error: "Falta configurar ADMIN_PASSWORD en Vercel." };
  }
  const given = request.headers.get("x-admin-password") ?? "";
  if (!timingSafeEqual(digest(given), digest(expected))) {
    return { ok: false, status: 401, error: "Contraseña incorrecta." };
  }
  return { ok: true };
}
