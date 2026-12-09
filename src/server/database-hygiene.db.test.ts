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
