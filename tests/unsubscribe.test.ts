import { test } from "node:test";
import assert from "node:assert/strict";
import { maskEmail, signUnsubscribe, verifyUnsubscribe } from "../lib/unsubscribe";

const S = "segredo-de-teste";

test("link assinado: ida e volta, e-mail normalizado", () => {
  const t = signUnsubscribe("  Fulano@Exemplo.com ", S)!;
  assert.equal(verifyUnsubscribe(t, S), "fulano@exemplo.com");
});

test("link assinado: rejeita adulteração, outra chave e formatos ruins", () => {
  const t = signUnsubscribe("a@b.com", S)!;
  const [, sig] = t.split(".");
  const forged = `${Buffer.from("c@b.com").toString("base64url")}.${sig}`;
  assert.equal(verifyUnsubscribe(forged, S), null);
  assert.equal(verifyUnsubscribe(t, "outra-chave"), null);
  assert.equal(verifyUnsubscribe(t.slice(0, -3), S), null);
  for (const bad of ["", "x", "a.b", null, 42, "a".repeat(700)]) assert.equal(verifyUnsubscribe(bad, S), null);
});

test("e-mail mascarado", () => {
  assert.equal(maskEmail("fulano@exemplo.com"), "fu****@exemplo.com");
  assert.equal(maskEmail("a@b.com"), "a*@b.com");
});
