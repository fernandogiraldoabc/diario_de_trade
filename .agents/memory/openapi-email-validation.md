---
name: OpenAPI email validation compatibility
description: Avoid an Orval/Zod version mismatch when adding email fields to API contracts.
---

For email input contracts, use an explicit string pattern rather than OpenAPI `format: email` until the generator and runtime Zod versions are aligned.

**Why:** The current generator emitted `zod.email()`, a Zod 4 helper, while the workspace runtime uses Zod 3. Code generation succeeded but the chained library typecheck failed.

**How to apply:** When extending contracts with email inputs, preserve server-side validation using a pattern and run codegen. Do not manually patch generated files or upgrade the entire validation stack as part of an unrelated feature.
