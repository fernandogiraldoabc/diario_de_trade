import assert from "node:assert/strict";
import test from "node:test";
import { isSystemTestAccount } from "./system-test-account";

test("hides automated accounts on reserved example domains", () => {
  for (const email of [
    "image-actions-fixture@example.com",
    "student-analista-operador-e2e@example.com",
    "student-trade-filter-e2e@example.com",
    "student_123_abc@example.com",
    "comparison-browser-student@example.invalid",
    "fixture@example.org",
    "fixture@example.net",
    " FIXTURE@EXAMPLE.COM ",
  ]) assert.equal(isSystemTestAccount({ email }), true, email);
});

test("keeps real mailboxes, missing email and names unrelated to fixture identity", () => {
  for (const email of ["student.test@gmail.com", "test@school.com", "user@notexample.com", "user@example.com.br", null, undefined, ""]) {
    assert.equal(isSystemTestAccount({ email }), false, String(email));
  }
});
