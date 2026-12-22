import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { ptBR } from "@clerk/localizations";

/**
 * Contexto da conta RoboStage (Clerk) no navegador.
 *
 * Fica só onde há conta de verdade: hub, login e mesa aberta por membro do
 * evento (é ele que renova a sessão durante a partida). O telão, a entrada por
 * código e a mesa de voluntário não carregam o SDK do Clerk nem as traduções.
 * No servidor, `auth()` depende só do middleware (proxy.ts), não deste provider.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider localization={ptBR} allowedRedirectOrigins={["https://showlive.robostage.com.br"]}>
      {children}
    </ClerkProvider>
  );
}
