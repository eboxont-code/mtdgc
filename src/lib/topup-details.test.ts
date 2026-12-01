import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { isTopup, productIdentifierHelp, topupDetailsWarning, validateProductDetails, validateProductIdentifier } from "./topup-details";

describe("top-up details", () => {
  test("control characters and markup remain rejected without a control regex", () => {
    for (let code = 0; code < 32; code += 1) {
      assert.notEqual(validateProductIdentifier("Region", `Nep${String.fromCharCode(code)}al`), null);
    }
    assert.notEqual(validateProductIdentifier("Region", "<Nepal>"), null);
    assert.notEqual(validateProductIdentifier("Region", "a".repeat(121)), null);
    assert.equal(validateProductIdentifier("Region", "Nepal"), null);
    assert.equal(validateProductIdentifier("Region", `Nep${String.fromCharCode(127)}al`), null);
  });
  test("only the existing top-up category qualifies", () => {
    assert.equal(isTopup("game-top-ups"), true);
    assert.equal(isTopup("gift-cards"), false);
    assert.equal(isTopup(null), false);
  });
  test("required IDs reject empty, letters and combined zone values", () => {
    for (const label of ["Player ID", "User ID", "Zone ID"]) {
      assert.notEqual(validateProductIdentifier(label, ""), null);
      assert.notEqual(validateProductIdentifier(label, "abc"), null);
      assert.notEqual(validateProductIdentifier(label, "123456 (1234)"), null);
      assert.equal(validateProductIdentifier(label, "123456"), null);
    }
  });
  test("recipient email and server format checks", () => {
    assert.notEqual(validateProductIdentifier("Recipient email", "bad@"), null);
    assert.equal(validateProductIdentifier("Recipient email", "buyer@example.com"), null);
    assert.notEqual(validateProductIdentifier("Server", "<script>"), null);
    assert.equal(validateProductIdentifier("Server", "Asia 1"), null);
  });
  test("checks only current required fields and reports missing ones", () => {
    assert.deepEqual(validateProductDetails(["Player ID", "Zone ID"], { "Player ID": "123", Email: "bad" }), { "Zone ID": "Please enter your zone ID." });
  });
  test("Mobile Legends separates first user number from bracketed zone", () => {
    assert.ok((productIdentifierHelp("Mobile Legends Diamonds", "User ID") ?? "").includes("first number"));
    assert.ok((productIdentifierHelp("Mobile Legends Diamonds", "Zone ID") ?? "").includes("without brackets"));
    assert.equal(productIdentifierHelp("PUBG Mobile UC", "Player ID"), null);
  });
  test("Mobile Legends requires separate numeric user and zone values", () => {
    assert.deepEqual(validateProductDetails(["User ID", "Zone ID"], { "User ID": "12345678", "Zone ID": "1234" }), {});
    assert.deepEqual(Object.keys(validateProductDetails(["User ID", "Zone ID"], { "User ID": "12345678 (1234)", "Zone ID": "(1234)" })), ["User ID", "Zone ID"]);
  });
  test("missing-field errors read as plain sentences", () => {
    assert.equal(validateProductIdentifier("PUBG Mobile player ID", ""), "Please enter your PUBG Mobile player ID.");
    assert.equal(validateProductIdentifier("In-game nickname for verification", ""), "Please enter your in-game nickname for verification.");
    assert.equal(validateProductIdentifier("Supercell ID email", ""), "Please enter your Supercell ID email.");
  });
  test("warning names only the listing's own fields", () => {
    assert.equal(topupDetailsWarning(["PUBG Mobile player ID", "In-game nickname for verification"]), "Check your PUBG Mobile player ID and in-game nickname for verification. Top-ups cannot be reversed once delivered.");
    assert.equal(topupDetailsWarning(["Supercell ID email", "Player tag"]), "Check your Supercell ID email and player tag. Top-ups cannot be reversed once delivered.");
    assert.doesNotMatch(topupDetailsWarning(["Free Fire player ID"]), /zone|server/i);
    assert.doesNotMatch(topupDetailsWarning([]), /zone|server/i);
  });
});
