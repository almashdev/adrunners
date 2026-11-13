-- Every foreign key has an index that starts with its columns.
select test.suite('04_fk_indexes');
select test.ok('index for ' || c.conrelid::regclass || ' ' || c.conname, exists (
  select 1 from pg_index i where i.indrelid = c.conrelid and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey and (i.indkey::int2[])[0] = c.conkey[1]))
from pg_constraint c join pg_namespace n on n.oid = c.connamespace where c.contype = 'f' and n.nspname = 'app';
