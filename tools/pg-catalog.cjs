// Read one selected schema. Shared by live servers and embedded replay.
module.exports = async function postgres(rows, namespace = "sales") {
  require("node:assert/strict").match(namespace, /^[a-z_][a-z0-9_]*$/);
  await rows("SET search_path = pg_catalog");
  const catalog = {
    version: (await rows("SELECT current_setting('server_version') AS v"))[0].v,
    objects: await rows(`SELECT relname AS name, relkind AS kind,
        pg_get_userbyid(relowner) AS owner, obj_description(oid,'pg_class') AS description,
        CASE WHEN relkind='p' THEN pg_get_partkeydef(oid) END AS partition_key,
        CASE WHEN relispartition THEN (SELECT parent.relname FROM pg_inherits
          JOIN pg_class parent ON inhparent=parent.oid
          WHERE inhrelid=pg_class.oid AND parent.relnamespace=pg_class.relnamespace) END AS parent,
        pg_get_expr(relpartbound,oid) AS bounds,
        CASE WHEN relkind IN ('v','m') THEN pg_get_viewdef(oid,true) END AS query
        FROM pg_class WHERE relnamespace='${namespace}'::regnamespace
        AND relkind IN ('r','p','v','m','f') ORDER BY relname`),
    columns: await rows(`SELECT c.relname AS owner,a.attname AS name,
        format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull AS mandatory,
        col_description(c.oid,a.attnum) AS description,
        CASE WHEN a.attidentity<>'' THEN
          (SELECT json_build_object('name',q.relname,'start',seqstart::text,'increment',seqincrement::text,
            'min',seqmin::text,'max',seqmax::text,'cache',seqcache::text,'cycle',seqcycle)
            FROM pg_depend dep JOIN pg_sequence s ON s.seqrelid=dep.objid JOIN pg_class q ON q.oid=s.seqrelid
            WHERE dep.refobjid=c.oid AND dep.refobjsubid=a.attnum AND dep.deptype='i'
            AND dep.classid='pg_class'::regclass AND dep.refclassid='pg_class'::regclass)
        END AS identity_settings,
        a.attidentity AS identity_kind,a.attgenerated AS generated,
        pg_get_expr(d.adbin,d.adrelid) AS expression, t.typname AS typename, t.typtype='e' AS enum_type
        FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
        JOIN pg_type t ON t.oid=a.atttypid
        LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
        WHERE c.relnamespace='${namespace}'::regnamespace AND c.relkind IN ('r','p','v','m','f')
        AND a.attnum>0 AND NOT a.attisdropped ORDER BY owner,a.attnum`),
    enums: await rows(`SELECT typname AS name,enumlabel AS label FROM pg_type
        JOIN pg_enum ON enumtypid=pg_type.oid WHERE typnamespace='${namespace}'::regnamespace
        ORDER BY typname,enumsortorder`),
    constraints: await rows(`SELECT c.relname AS owner,k.conname AS name,k.contype AS kind,
        pg_get_constraintdef(k.oid) AS definition, pg_get_expr(k.conbin,k.conrelid) AS expression,
        (SELECT ix.indnullsnotdistinct FROM pg_index ix WHERE ix.indexrelid=k.conindid AND k.contype='u') AS nulls_equal,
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
        WHERE c.relnamespace='${namespace}'::regnamespace ORDER BY owner,name`),
    indexes: await rows(`SELECT t.relname AS owner,i.relname AS name,m.amname AS method,
        ix.indisunique AS is_unique, ix.indnullsnotdistinct AS nulls_equal, ix.indisvalid AS valid,
        (SELECT json_agg(a.attname ORDER BY n) FROM unnest(ix.indkey) WITH ORDINALITY AS x(col,n)
          JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=col WHERE n>ix.indnkeyatts) AS included,pg_get_indexdef(i.oid) AS definition,
        pg_get_expr(ix.indpred,t.oid) AS predicate,
        (SELECT json_agg(json_build_object('field',a.attname,'opclass',CASE WHEN NOT o.opcdefault THEN o.opcname END,
          'descending',pg_index_column_has_property(i.oid,n::int,'desc'),
          'first',pg_index_column_has_property(i.oid,n::int,'nulls_first'),
          'expression',pg_get_indexdef(i.oid,n::int,true)) ORDER BY n)
          FROM unnest(ix.indkey,ix.indclass) WITH ORDINALITY AS x(col,op,n)
          LEFT JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=col
          LEFT JOIN pg_opclass o ON o.oid=op WHERE n<=ix.indnkeyatts) AS keys
        FROM pg_index ix JOIN pg_class i ON i.oid=ix.indexrelid
        JOIN pg_class t ON t.oid=ix.indrelid JOIN pg_am m ON m.oid=i.relam
        WHERE t.relnamespace='${namespace}'::regnamespace AND NOT EXISTS
        (SELECT FROM pg_constraint k WHERE k.conindid=i.oid AND k.contype IN ('p','u','x'))
        ORDER BY owner,name`),
    dependencies: await rows(`SELECT DISTINCT v.relname AS owner,t.relname AS target
        FROM pg_rewrite r JOIN pg_class v ON v.oid=r.ev_class
        JOIN pg_depend d ON d.objid=r.oid AND d.classid='pg_rewrite'::regclass
        JOIN pg_class t ON t.oid=d.refobjid AND d.refclassid='pg_class'::regclass
        WHERE v.relnamespace='${namespace}'::regnamespace AND t.relnamespace=v.relnamespace
        AND v.oid<>t.oid AND v.relkind IN ('v','m') ORDER BY owner,target`),
  };
  // Read additional objects separately to preserve a sparse catalog on simple schemas.
  const extra = {
    security:
      await rows(`SELECT relname AS name, relrowsecurity AS enabled, relforcerowsecurity AS forced,
        'security_invoker=true' = ANY(reloptions) AS invoker FROM pg_class
        WHERE relnamespace='${namespace}'::regnamespace
        AND (relrowsecurity OR relforcerowsecurity OR 'security_invoker=true' = ANY(reloptions)) ORDER BY relname`),
    policies:
      await rows(`SELECT tablename AS owner, policyname AS name, permissive, roles::text[] AS roles,
        cmd, qual, with_check FROM pg_policies WHERE schemaname='${namespace}' ORDER BY tablename,policyname`),
    routines: await rows(`SELECT p.proname AS name, l.lanname AS language,
        p.proargnames AS names, ARRAY(SELECT format_type(x,NULL) FROM unnest(p.proargtypes) x) AS types,
        p.provolatile AS volatility,format_type(p.prorettype,NULL) AS result,
        CASE WHEN p.prokind='f' AND NOT p.proretset AND NOT p.prosecdef AND p.proargmodes IS NULL
          AND p.pronargdefaults=0 AND p.proconfig IS NULL AND NOT p.proisstrict AND p.proparallel='u'
          AND p.prosqlbody IS NULL AND l.lanname='sql' THEN p.prosrc END AS body
        FROM pg_proc p JOIN pg_language l ON l.oid=p.prolang WHERE p.pronamespace='${namespace}'::regnamespace
        ORDER BY p.proname,p.proargtypes::text`),
    routineDependencies: await rows(`SELECT DISTINCT v.relname AS owner,p.proname AS target
        FROM pg_rewrite r JOIN pg_class v ON v.oid=r.ev_class
        JOIN pg_depend d ON d.objid=r.oid AND d.classid='pg_rewrite'::regclass
        JOIN pg_proc p ON p.oid=d.refobjid AND d.refclassid='pg_proc'::regclass
        WHERE v.relnamespace='${namespace}'::regnamespace AND p.pronamespace=v.relnamespace
        AND v.relkind IN ('v','m') ORDER BY owner,target`),
  };
  for (const [key, value] of Object.entries(extra)) if (value.length) catalog[key] = value;
  return catalog;
};
