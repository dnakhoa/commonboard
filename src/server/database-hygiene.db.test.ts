import { describe, expect, it } from "vitest";
import { psqlRows } from "../../test/db/harness";

// The private schema holds helpers for the database's own functions and row-level security.

describe("Private functions", () => {
  it("are callable by no one by default: execute is granted only to the roles that need it", () => {
    const open = psqlRows(`
      select p.oid::regprocedure
      from pg_proc p
      where p.pronamespace = 'private'::regnamespace
        and (p.proacl is null
          or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
          or has_function_privilege('anon', p.oid, 'execute'))
      order by 1;
    `);
    expect(open).toEqual([]);
  });

  it("run with their caller's rights when they only read", () => {
    const definers = psqlRows(`
      select p.oid::regprocedure
      from pg_proc p
      where p.oid = 'private.someday_column(uuid)'::regprocedure and p.prosecdef;
    `);
    expect(definers).toEqual([]);
  });
});

// What keeps one person's boards from another holds for the whole schema, so a new table or function
// is held to it on the day it is added.

describe("The public schema", () => {
  it("has row-level security on every table", () => {
    const open = psqlRows(`
      select c.oid::regclass from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity;
    `);
    expect(open).toEqual([]);
  });

  it("is only read directly: every change goes through a function", () => {
    const writable = psqlRows(`
      select c.oid::regclass || ' ' || r.role || ' ' || w.may
      from pg_class c, unnest(array['anon', 'authenticated']) r(role), unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) w(may)
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v')
        and (has_table_privilege(r.role, c.oid, w.may)
          or (w.may in ('INSERT', 'UPDATE') and has_any_column_privilege(r.role, c.oid, w.may)))
      order by 1;
    `);
    expect(writable).toEqual([]);
  });

  it("shows nothing and does nothing for someone signed out", () => {
    const open = psqlRows(`
      select c.oid::regclass::text from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v') and has_table_privilege('anon', c.oid, 'SELECT')
      union all
      select p.oid::regprocedure::text from pg_proc p
      where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute');
    `);
    expect(open).toEqual([]);
  });

  it("has views that keep to the reader's own rows", () => {
    const wide = psqlRows(`
      select c.oid::regclass from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
        and not coalesce(c.reloptions @> array['security_invoker=true'], false);
    `);
    expect(wide).toEqual([]);
  });

  it("has an index for every foreign key, so removing a board or a card stays quick", () => {
    const bare = psqlRows(`
      select k.conrelid::regclass || ' ' || k.conname from pg_constraint k
      where k.contype = 'f' and k.connamespace = 'public'::regnamespace
        and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indkey[0] = k.conkey[1])
      order by 1;
    `);
    expect(bare).toEqual([]);
  });
});

describe("Functions that run with the database owner's rights", () => {
  it("name the schemas they use, so no one can slip another in", () => {
    const loose = psqlRows(`
      select p.oid::regprocedure from pg_proc p
      where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace, 'gate'::regnamespace)
        and p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') !~ 'search_path='
      order by 1;
    `);
    expect(loose).toEqual([]);
  });
});
