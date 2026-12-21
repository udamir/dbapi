const { PGlite } = require('@electric-sql/pglite')

module.exports = async function catalog(sql) {
  const db = new PGlite()
  const rows = async text => (await db.query(text)).rows
  try {
    await db.exec(sql)
    await db.exec("SET search_path = pg_catalog")
    return {
      version: (await rows('SHOW server_version'))[0].server_version,
      objects: await rows(`SELECT relname AS name, relkind AS kind,
        CASE WHEN relkind IN ('v','m') THEN pg_get_viewdef(oid,true) END AS query
        FROM pg_class WHERE relnamespace='sales'::regnamespace
        AND relkind IN ('r','p','v','m','f') ORDER BY relname`),
      columns: await rows(`SELECT c.relname AS owner,a.attname AS name,
        format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull AS mandatory,
        a.attidentity AS identity_kind,a.attgenerated AS generated,
        pg_get_expr(d.adbin,d.adrelid) AS expression, t.typname AS typename, t.typtype='e' AS enum_type
        FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
        JOIN pg_type t ON t.oid=a.atttypid
        LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
        WHERE c.relnamespace='sales'::regnamespace AND c.relkind IN ('r','p','v','m','f')
        AND a.attnum>0 AND NOT a.attisdropped ORDER BY owner,a.attnum`),
      enums: await rows(`SELECT typname AS name,enumlabel AS label FROM pg_type
        JOIN pg_enum ON enumtypid=pg_type.oid WHERE typnamespace='sales'::regnamespace
        ORDER BY typname,enumsortorder`),
      constraints: await rows(`SELECT c.relname AS owner,k.conname AS name,k.contype AS kind,
        pg_get_constraintdef(k.oid) AS definition, pg_get_expr(k.conbin,k.conrelid) AS expression,
        k.condeferred AS deferred, k.confmatchtype AS match_type,
        k.confdeltype AS delete_action,k.confupdtype AS update_action,k.convalidated AS validated,k.condeferrable AS deferrable_flag,
        (SELECT json_agg(a.attname ORDER BY n) FROM unnest(k.conkey) WITH ORDINALITY AS x(i,n)
          JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=i) AS fields,
        (SELECT json_agg(a.attname ORDER BY n) FROM unnest(k.confdelsetcols) WITH ORDINALITY AS x(i,n)
          JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=i) AS delete_fields,
        (SELECT json_agg(a.attname ORDER BY n) FROM pg_index ix CROSS JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS x(i,n)
          JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=i
          WHERE ix.indexrelid=k.conindid AND k.contype IN ('p','u') AND n>ix.indnkeyatts) AS covered,
        f.relname AS target,
        (SELECT json_agg(a.attname ORDER BY n) FROM unnest(k.confkey) WITH ORDINALITY AS x(i,n)
          JOIN pg_attribute a ON a.attrelid=f.oid AND a.attnum=i) AS targets
        FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
        LEFT JOIN pg_class f ON f.oid=k.confrelid AND f.relnamespace=c.relnamespace
        WHERE c.relnamespace='sales'::regnamespace ORDER BY owner,name`),
      indexes: await rows(`SELECT t.relname AS owner,i.relname AS name,m.amname AS method,
        ix.indisunique AS is_unique,pg_get_indexdef(i.oid) AS definition,
        pg_get_expr(ix.indpred,t.oid) AS predicate,
        (SELECT json_agg(json_build_object('field',a.attname,'opclass',o.opcname,
          'expression',pg_get_indexdef(i.oid,n::int,true)) ORDER BY n)
          FROM unnest(ix.indkey,ix.indclass) WITH ORDINALITY AS x(col,op,n)
          LEFT JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=col
          LEFT JOIN pg_opclass o ON o.oid=op WHERE n<=ix.indnkeyatts) AS keys
        FROM pg_index ix JOIN pg_class i ON i.oid=ix.indexrelid
        JOIN pg_class t ON t.oid=ix.indrelid JOIN pg_am m ON m.oid=i.relam
        WHERE t.relnamespace='sales'::regnamespace AND NOT EXISTS
        (SELECT FROM pg_constraint k WHERE k.conindid=i.oid AND k.contype IN ('p','u','x'))
        ORDER BY owner,name`),
      dependencies: await rows(`SELECT DISTINCT v.relname AS owner,t.relname AS target
        FROM pg_rewrite r JOIN pg_class v ON v.oid=r.ev_class
        JOIN pg_depend d ON d.objid=r.oid AND d.classid='pg_rewrite'::regclass
        JOIN pg_class t ON t.oid=d.refobjid AND d.refclassid='pg_class'::regclass
        WHERE v.relnamespace='sales'::regnamespace AND t.relnamespace=v.relnamespace
        AND v.oid<>t.oid AND v.relkind IN ('v','m') ORDER BY owner,target`)
    }
  } finally { await db.close() }
}
