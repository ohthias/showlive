/**
 * Cabeçalhos de segurança enviados em todas as respostas (next.config.ts).
 * Referências: OWASP Secure Headers e ASVS 5.0, capítulo V3 (Web Frontend).
 *
 * A CSP é estática de propósito: usar nonce obrigaria todas as páginas a
 * serem renderizadas a cada requisição. Por isso `script-src` ainda aceita
 * scripts inline (os do Next e o do tema em app/layout.tsx), mas só carrega
 * arquivos deste site, do Clerk e do desafio anti-robô que o Clerk usa.
 */

/** O domínio do Clerk vem codificado na própria chave pública (pk_live_<base64 de "dominio$">). */
export function clerkOrigin(publishableKey: string | undefined): string | null {
  const encoded = publishableKey?.match(/^pk_(?:live|test)_(.+)$/)?.[1];
  if (!encoded) return null;
  const host = Buffer.from(encoded, "base64").toString("utf8").replace(/\$$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host) ? `https://${host}` : null;
}

const CLERK_PROTECT = "https://*.protect.clerk.com";
const TURNSTILE = "https://challenges.cloudflare.com";

export function contentSecurityPolicy({ publishableKey, dev = false }: { publishableKey?: string; dev?: boolean }): string {
  // Sem a chave no build não dá para saber o domínio: aceita https para o login não quebrar.
  const clerk = clerkOrigin(publishableKey) ?? "https:";
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", clerk, TURNSTILE, CLERK_PROTECT, ...(dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    // Fundo, logo e vídeo do telão são links https escolhidos pela organização.
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "media-src": ["'self'", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", clerk, "https://clerk-telemetry.com", "https://*.clerk-telemetry.com", `${CLERK_PROTECT}:*`, ...(dev ? ["ws:"] : [])],
    "worker-src": ["'self'", "blob:"],
    // Transmissões aceitas em lib/live/screen.ts → cameraEmbed.
    "frame-src": ["'self'", "https://www.youtube-nocookie.com", "https://player.twitch.tv", "https://player.vimeo.com", TURNSTILE, CLERK_PROTECT],
    // O hub mostra a prévia do telão num iframe do próprio site.
    "frame-ancestors": ["'self'"],
    "form-action": ["'self'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

export function securityHeaders(opts: { publishableKey?: string; dev?: boolean }) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(opts) },
    { key: "Strict-Transport-Security", value: "max-age=63072000" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    // As URLs /e, /mesa e /entrar podem conter códigos: outros sites só recebem o domínio.
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    // A câmera é usada pelo telão.
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  ];
}
