import { permanentRedirect } from "next/navigation";

/** Endereço antigo das Configurações gerais. */
export default function PreferencesPage() {
  permanentRedirect("/hub/configuracoes");
}
