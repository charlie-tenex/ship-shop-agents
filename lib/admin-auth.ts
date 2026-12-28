import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";

export const ADMIN_COOKIE_NAME = "admin_auth";

function signature(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Session signing is not configured");
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function signToken(scope: string, id: string) {
  const body = id + "." + (Date.now() + 86400000);
  return body + "." + signature(scope + ":" + body);
}

export function verifyToken(scope: string, token?: string) {
  if (!token || token.length > 256 || !process.env.SESSION_SECRET) return;
  const [id, expires, mac, extra] = token.split(".");
  if (!id || extra !== undefined || !mac || !(Number(expires) > Date.now()))
    return;
  const expected = Buffer.from(signature(scope + ":" + id + "." + expires));
  const provided = Buffer.from(mac);
  if (
    expected.length === provided.length &&
    timingSafeEqual(expected, provided)
  )
    return id;
}

export function createSession(password: unknown) {
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD)
    return;
  return signToken("admin", randomUUID());
}
