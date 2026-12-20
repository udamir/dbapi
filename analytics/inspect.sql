-- PG 17. Bind $1 to a schema name. This slice targets the worked example.
WITH rel AS (
  SELECT c.oid, c.relname, c.relkind
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname=$1 AND c.relkind IN ('r','p','v','m')
)
SELECT 'column' AS kind, r.relname AS owner_name, a.attname AS name,
  jsonb_build_object('position',a.attnum,'nativeType',format_type(a.atttypid,a.atttypmod),
    'notNull',a.attnotnull,'generated',a.attgenerated,'identity',a.attidentity,
    'expression',pg_get_expr(d.adbin,d.adrelid)) AS details
FROM rel r JOIN pg_attribute a ON r.oid=a.attrelid
LEFT JOIN pg_attrdef d ON d.adrelid=r.oid AND d.adnum=a.attnum
WHERE a.attnum>0 AND NOT a.attisdropped
UNION ALL
SELECT 'constraint',r.relname,c.conname,
  jsonb_build_object('definition',pg_get_constraintdef(c.oid),'validated',c.convalidated)
FROM rel r JOIN pg_constraint c ON c.conrelid=r.oid
UNION ALL
SELECT 'index',r.relname,i.relname,
  jsonb_build_object('definition',pg_get_indexdef(i.oid),'valid',x.indisvalid,
    'constraintOwner',c.conname)
FROM rel r JOIN pg_index x ON x.indrelid=r.oid JOIN pg_class i ON i.oid=x.indexrelid
LEFT JOIN pg_constraint c ON c.conindid=i.oid AND c.contype IN ('p','u','x')
UNION ALL
SELECT 'view',$1,r.relname,jsonb_build_object('query',pg_get_viewdef(r.oid),'kind',r.relkind)
FROM rel r WHERE r.relkind IN ('v','m')
UNION ALL
SELECT 'enum',$1,t.typname,jsonb_agg(e.enumlabel ORDER BY e.enumsortorder)
FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace JOIN pg_enum e ON e.enumtypid=t.oid
WHERE n.nspname=$1 GROUP BY t.oid,t.typname
ORDER BY 1,2,3;
