import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PGlite (Postgres embutido do modo local) carrega WASM do próprio pacote.
  serverExternalPackages: ["@electric-sql/pglite"],
  // O telão é aberto em TVs e projetores por horas seguidas: nada de
  // indexar páginas de evento.
  async headers() {
    return [
      {
        source: "/e/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/mesa/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/banca/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        // Mídia estática de public/: sem isto o Next manda max-age=0 e cada
        // visita revalida todas as imagens. Os nomes não têm hash, então o
        // prazo é de um dia, com atualização em segundo plano por mais sete.
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
