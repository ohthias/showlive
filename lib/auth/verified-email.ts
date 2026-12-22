/**
 * Convites são feitos por e-mail, então o e-mail é o que prova quem a pessoa
 * é. Só vale um endereço que a conta confirmou no Clerk: sem isso, alguém
 * poderia cadastrar o e-mail de outra pessoa e receber o convite dela.
 */

interface EmailLike {
  id: string;
  emailAddress: string;
  verification: { status: string } | null;
}

export interface AccountEmails {
  primaryEmailAddressId: string | null;
  emailAddresses: EmailLike[];
}

const isVerified = (e: EmailLike) => e.verification?.status === "verified";

/** E-mail principal confirmado; senão, o primeiro confirmado; senão, vazio. */
export function verifiedEmail(user: AccountEmails): string {
  const confirmed = user.emailAddresses.filter(isVerified);
  const chosen = confirmed.find((e) => e.id === user.primaryEmailAddressId) ?? confirmed[0];
  return chosen?.emailAddress.toLowerCase() ?? "";
}

export function ownsEmail(user: AccountEmails, email: string): boolean {
  return user.emailAddresses.some((e) => isVerified(e) && e.emailAddress.toLowerCase() === email.toLowerCase());
}
