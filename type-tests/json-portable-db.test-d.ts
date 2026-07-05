import { expectTypeOf } from 'expect-type';
import { Collection, JsonPortableDB, Storage } from 'json-portable-db';
import type { JsonPortableDBOptions, SavedPayload, WithId } from 'json-portable-db';

// The options bag: `path` is a required string.
expectTypeOf<JsonPortableDBOptions>().toHaveProperty('path').toEqualTypeOf<string>();

// WithId is the primary-key contract: a numeric `id`.
expectTypeOf<WithId>().toEqualTypeOf<{ id: number }>();

// SavedPayload shape emitted on `saved`.
expectTypeOf<SavedPayload>().toEqualTypeOf<{ path: string }>();

// collection<T>() returns a typed Collection<T>; reads infer to `T | undefined`.
type Todo = { id: number; title: string; done: boolean };
const db = new JsonPortableDB({ path: 'db.json' });
const todos = db.collection<Todo>('todos');

expectTypeOf(todos).toEqualTypeOf<Collection<Todo>>();
expectTypeOf(todos.get(1)).toEqualTypeOf<Todo | undefined>();
expectTypeOf(todos.findOne(1)).toEqualTypeOf<Todo | undefined>();
expectTypeOf(todos.findOne((r) => r.done)).toEqualTypeOf<Todo | undefined>();
expectTypeOf(todos.size).toEqualTypeOf<number>();
expectTypeOf(todos.delete(1)).toEqualTypeOf<boolean>();

// upsert accepts a partial patch of the NON-id fields...
todos.upsert(1, { title: 'x' });
todos.upsert(1, { done: true, title: 'y' });

// ...and rejects changing the id via the patch at the type level (clave === row.id).
// @ts-expect-error el id es inmutable en upsert: Partial<Omit<T, 'id'>>.
todos.upsert(1, { id: 2 });

// Storage is exported and constructible as a consumer would.
expectTypeOf(Storage).toBeConstructibleWith('db.json', false);
