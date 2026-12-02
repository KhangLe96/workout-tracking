## Behavioral Guidelines

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## Coding Style

- With `lodash` iteratee helpers (`groupBy`, `sortBy`, `keyBy`, `uniqBy`, etc.), favor the explicit arrow-function form over the string-property shorthand — e.g. `groupBy(items, item => item.gtin)` instead of `groupBy(items, 'gtin')`. The arrow form is type-checked and refactor-safe.
- When a function or method takes more than 4 parameters, accept a single params object typed with a dedicated `...ParamsType` (one type per file, per the Types & Interfaces rules) and destructure inside the body. Constructor dependency injection is exempt.
- Favor `.reduce` (and the more specific `.map`/`.filter`/`.flatMap`) over an imperative `for..of` loop when aggregating or transforming a list into a new value or collection. Keep `for..of` for side-effecting iteration such as sequential `await`s, logging, or building several accumulators at once, where a functional form would hurt clarity.
- Use a `lodash` function wherever one fits instead of a hand-rolled equivalent — e.g. `isNil(value)` over `value === null || value === undefined`, and likewise `isEmpty`, `omitBy`, `pick`, `uniq`. Hand-roll only when the check is narrower than the lodash helper (e.g. `value === undefined` alone, where `null` must stay distinct).
- Create a new helper file only when the code is reused across files or is broadly useful. Otherwise keep the function private to the file (or class) that uses it — a single-caller helper does not earn its own module.
- Order methods caller-first: a callee goes below the method that calls it, so a class reads top-down from its entry points into the details. When several callers share a callee, place it after the last one.
- Name every boolean as a predicate, prefixed with `is` or `does` (`has`/`can` where one of those reads more naturally) — e.g. `isMissingCarrierRoute` instead of `missingCarrierRoute`. Applies to variables, type/object properties, and functions returning a boolean, so the name never reads as a plain noun.

## Database Access

- Never use raw SQL or `QueryBuilder` in services — all database queries belong in a dedicated repository class for the entity.
- Each entity should have its own repository (e.g. `CategoryRepository`) that encapsulates complex queries.
- Prefer TypeORM's repository methods (`find`, `findOne`, `exists`, etc.) over `QueryBuilder` when possible. Use `QueryBuilder` only when the query requires joins across entities, complex conditions, or features not supported by the repository API.

## Types & Interfaces

- Use `type` for object shape definitions (e.g. `export type StockByGtinRowType = { ... };`).
- Use `interface` only when a class will implement it.
- Each type or interface must live in its own file, and the file name must match the type/interface name (e.g. `MerchantStockByGtinType` → `types/merchant-stock-by-gtin.type.ts`).
- Types must end with suffix `Type` (e.g. `EligibleMerchantOfferType`).
- Interfaces must end with suffix `Interface` (e.g. `ShippingConfigurationInterface`).
- Enums must end with suffix `Enum` (e.g. `MarketplaceEnum`).
- Classes should include their role as a suffix (e.g. `StockLookupService`, `InventoryStockRepository`, `MerchantEntity`).

## Migrations

- Never create migration files manually — always generate them so TypeORM can diff entities against the real schema.
- Migration file names are kebab-case: pass a kebab-case name to the generator (`npm run migration:generate -- src/<feature>/migrations/create-exercise-and-muscle-group-tables`). The file becomes `<timestamp>-create-exercise-and-muscle-group-tables.ts`, and the class stays PascalCase.
- After generation, remove the redundant `name` property TypeORM adds to the class (e.g. `name = 'AddNoteToInventoryStock1778040244789'`) — it duplicates the class name and is not used by the existing codebase.
- After generation, replace every hardcoded schema string (e.g. `"inventory"."table_name"`) with a schema constant. TypeORM always hardcodes the schema — this is a required post-generation edit before committing:
  - If no constant exists, define one at the top of the file: `const schema = process.env.<APP>_DB_SCHEMA || '<default>';` (e.g. `process.env.AKENEO_DB_SCHEMA || 'akeneo'`).
  - Assign it to a local `schema` variable for consistency and easy replacement: `const schema = INVENTORY_DB_SCHEMA;`
- Format SQL for readability — one clause/column per line, consistent indentation:
  ```typescript
  await queryRunner.query(`
      CREATE TABLE ${schema}."category" (
          "code" varchar NOT NULL,
          "data" jsonb,
          "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
          "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
          CONSTRAINT "PK_category_code" PRIMARY KEY ("code")
      )
  `);
  ```
