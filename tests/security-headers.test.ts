import { describe, expect, it } from "vitest";
import { clerkOrigin, contentSecurityPolicy, securityHeaders } from "../lib/security/headers";
import { cameraEmbed } from "../lib/live/screen";

const key = (host: string) => `pk_live_${Buffer.from(`${host}$`).toString("base64")}`;
const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("cabeçalhos de segurança", () => {
  it("lê o domínio do Clerk da chave pública", () => {
    expect(clerkOrigin(key("clerk.robostage.com.br"))).toBe("https://clerk.robostage.com.br");
    expect(clerkOrigin(undefined)).toBeNull();
    expect(clerkOrigin(key("x.com; script-src *"))).toBeNull();
  });

  it("só libera o domínio do Clerk em scripts, e eval apenas em desenvolvimento", () => {
    const csp = contentSecurityPolicy({ publishableKey: key("clerk.robostage.com.br") });
    expect(directive(csp, "script-src").split(" ")).toContain("https://clerk.robostage.com.br");
    expect(directive(csp, "script-src").split(" ")).not.toContain("https:");
    expect(csp).not.toContain("unsafe-eval");
    expect(contentSecurityPolicy({ dev: true })).toContain("unsafe-eval");
  });

  it("libera todos os provedores de transmissão do telão", () => {
    const frames = directive(contentSecurityPolicy({}), "frame-src");
    for (const url of ["https://youtu.be/dQw4w9WgXcQ", "https://twitch.tv/robostage", "https://vimeo.com/123456"])
      expect(frames).toContain(new URL(cameraEmbed(url)!.src).origin);
  });

  it("impede que outros sites embutam o app, sem bloquear a prévia do hub", () => {
    expect(directive(contentSecurityPolicy({}), "frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(securityHeaders({}).find((h) => h.key === "Permissions-Policy")?.value).toContain("camera=(self)");
  });
});
