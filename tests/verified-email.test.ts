import { describe, expect, it } from "vitest";
import { ownsEmail, verifiedEmail } from "../lib/auth/verified-email";

const mail = (id: string, emailAddress: string, status: string | null) => ({ id, emailAddress, verification: status ? { status } : null });

describe("e-mail confirmado", () => {
  it("ignora e-mail não confirmado, mesmo sendo o principal", () => {
    const user = { primaryEmailAddressId: "a", emailAddresses: [mail("a", "vitima@escola.br", "unverified")] };
    expect(verifiedEmail(user)).toBe("");
    expect(ownsEmail(user, "vitima@escola.br")).toBe(false);
  });

  it("prefere o principal e cai para outro confirmado", () => {
    const emailAddresses = [mail("a", "a@x.br", "verified"), mail("b", "B@x.br", "verified"), mail("c", "c@x.br", null)];
    expect(verifiedEmail({ primaryEmailAddressId: "b", emailAddresses })).toBe("b@x.br");
    expect(verifiedEmail({ primaryEmailAddressId: "c", emailAddresses })).toBe("a@x.br");
    expect(ownsEmail({ primaryEmailAddressId: "a", emailAddresses }, "b@X.br")).toBe(true);
  });
});
