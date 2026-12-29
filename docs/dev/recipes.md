# How to add something

Short ways through the code for the changes that come up most. Each ends with `RAPPEN_DB=local pnpm check`.

## A shop

A purchase lands in Review although everybody knows the shop. Shops stand in `packages/core/src/recognise/catalogue/`, one line each: name, then the words banks write.

1. Add an invented example to the right file in `packages/core/test/booking-texts/`. The columns are separated by tabs: the text, the category, and `-` or a note.
2. See it fail: `cd packages/core && pnpm test recognise`
3. Add the line to the catalogue, under its category:

```
['Rent-a-Bike', 'RENT A BIKE | RENTABIKE'],
```

Write the words in capitals, without accents, umlauts as `AE`. A third value says how sure it is, for example `'surname'` for a shop that is also a family name. `lines.ts` in the same folder explains all of them.

Bookings that are already there do not move by themselves. The app offers to sort them again, and people decide.

## A bank

For most banks there is nothing to do. camt.053 works for every bank that offers it. For a CSV, the app guesses the columns, shows what it understood, and lets people correct it.

If a file is guessed wrong:

1. Invent a file of the same shape, with the same first lines, separators and signs.
2. Add a test next to `packages/core/test/ubs.test.ts`.
3. Improve `guessMapping` in `packages/core/src/csv.ts`.

A whole new format gets a function of its own that returns `ParsedStatement` from `parsed.ts`, like `parseCamt053`, and a branch in `apps/api/src/imports/import.service.ts`.

**Never touch `booking-key.ts`.** It recognises bookings that are already stored. If it changes, people get everything twice.

## A category

1. Add it to `CATEGORY_TREE` in `packages/core/src/categories.ts`. The key never changes later, so choose it well.
2. Add its names to `category-names.ts`, in all languages. TypeScript asks for them.
3. Write a migration that adds it to households that exist. `20261223000014_category_tree` shows how, also for people who had made the same one themselves.

## A text

Every word stands in `apps/web/src/strings/`, one file for each language. Add it to `en.ts`, and TypeScript shows where it is missing. Short, plain words, German with "ss". Texts of mails are in `apps/api/src/mail/texts.ts`.

The core and the api never send a sentence, only a reason such as `name-taken`. The page has the words for it.

## A language

1. Add it to `LANGUAGES` in `packages/core/src/language.ts`.
2. Copy `apps/web/src/strings/en.ts`, translate it, and name the file in `strings.ts`.
3. TypeScript shows the rest: names of categories, words people search for, mails.

## A route

Say you want to rename a tag, `PUT /tags/:id`.

1. **Test first,** in `apps/api/test`: it works, a wrong body is refused, and the id of somebody else answers 404.
2. **The controller** says what may come in, and who may do it:

```
@UseGuards(Exists('tag'))
@HttpCode(204)
@Put(':id')
rename(@Param('id') id: string, @Body(new ZodPipe(Name)) { name }: z.infer<typeof Name>) {
  return this.tags.rename(id, name)
}
```

3. **A new kind of id** needs a line in `common/exists.guard.ts`.
4. **The service** does the work. Changes already wait for each other, so it needs no lock. Bookings are read through `LedgerReader`.
5. **The answer** gets a type in `packages/core/src/dto.ts`, which the page uses too.
6. **In the page,** add a query to `lib/queries.ts`, or a change through `useAction`.
7. **Add the route** to [the list](api.md). The tests ask for it, and for a case that tries it as the partner.

## A setting

1. Read it in `apps/api/src/common/settings.ts`, with a value that works when it is missing.
2. If a wrong value would be unsafe, add a sentence to `problemsWithSettings`. It names the setting, never the value.
3. Pass it on in `server/compose.yaml`. If people should see it, also add it to the template in `server/rappen`.
4. Add it to [Configuration](configuration.md).

A server from before does not have the new line in its `.env`. So without it, everything has to work as it did.

## Change the database

1. Change `apps/api/prisma/schema.prisma`.
2. Let Prisma write the difference between the old and the new schema. The first line needs a database with the old state, for example the demo:

```
cd apps/api
export DATABASE_URL="$(node ../../scripts/db.mjs url)"
pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
```

3. Put it into a new folder, `prisma/migrations/YYYYMMDD0000NN_short_name/migration.sql`, with the next number.
4. Think of a full database: a new column needs a default, and changing rows needs a test that starts with old ones. `category-tree-migration.test.ts` shows how.
5. `pnpm build` makes the types anew, and the next start brings the database up to date.

A migration that has run anywhere is never edited. A mistake gets another migration.
