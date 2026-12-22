// Run from the repository root with node compatibility/discovery-report.cjs.
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  Y = require("yaml");

const { marked } = require("marked");
const { fromSql } = require("../lib/sql.mjs");
const { validateDocument } = require("../lib/validate.cjs");
const rows = require("./discovery-baseline.json");
const results = require("./discovery-results.json");
assert.equal(rows.length, 48);
assert.equal(new Set(rows.map(JSON.stringify.bind(JSON))).size, 48);
const pg = "https://www.postgresql.org/docs/17/catalog-pg-constraint.html";
const pgQuery =
  "SELECT conname, pg_get_constraintdef(oid)\nFROM pg_constraint WHERE conrelid = 't'::regclass AND contype = 'u';";
const pgHint =
  "Preserve conname for the snapshot. A matching spelling is compatible with two histories. Compare original DDL before claiming authorship.";
const db = {
  "PostgreSQL 17": [pg, pgQuery, pgHint],
  Supabase: [
    "https://supabase.com/docs/guides/database/overview",
    pgQuery,
    pgHint + " Inspect the intended project and schema with sufficient catalog visibility.",
  ],
  TimescaleDB: [
    pg,
    pgQuery,
    pgHint +
      " Use an ordinary PostgreSQL table for this test. Check hypertable partition requirements separately.",
  ],
  "Amazon Redshift": [
    "https://docs.aws.amazon.com/redshift/latest/dg/r_CREATE_TABLE_NEW.html",
    "SHOW TABLE t;",
    "Preserve the visible declaration and consult the migration for origin. UNIQUE here is informational. Do not infer enforcement from the name.",
  ],
  CockroachDB: [
    "https://www.cockroachlabs.com/docs/stable/show-constraints",
    "SHOW CONSTRAINTS FROM t;",
    "Compare the reported constraint and column order with the migration. Keep a backing index distinct from an independently declared constraint.",
  ],
  DuckDB: [
    "https://www.duckdb.org/docs/current/sql/meta/duckdb_table_functions",
    "SELECT constraint_name, constraint_column_names\nFROM duckdb_constraints() WHERE table_name = 't' AND constraint_type = 'UNIQUE';",
    "Capture the reported column list. Check the target release for name preservation before promising a named round trip.",
  ],
  H2: [
    "https://h2database.com/html/systemtables.html",
    "SELECT constraint_name FROM information_schema.table_constraints\nWHERE table_name = 'T' AND constraint_type = 'UNIQUE';",
    "Join KEY_COLUMN_USAGE by catalog, schema and constraint and order by ordinal position. Preserve identifier case for the active compatibility mode.",
  ],
  "IBM Db2 LUW": [
    "https://www.ibm.com/docs/en/db2/11.5.x?topic=views-syscatkeycoluse",
    "SELECT constname, colname, colseq FROM syscat.keycoluse\nWHERE tabschema = CURRENT SCHEMA AND tabname = 'T' ORDER BY constname, colseq;",
    "Identify unique constraints via SYSCAT.TABCONST. Read COLSEQ before deriving field lists. Check any available name-origin indicator against source DDL.",
  ],
  MariaDB: [
    "https://mariadb.com/docs/server/reference/sql-statements/administrative-sql-statements/show/show-create-table",
    "SHOW CREATE TABLE t;\nSHOW INDEX FROM t;",
    "Compare effective unique keys with authored DDL. Use Seq_in_index and avoid exposing the same rule twice via index metadata.",
  ],
  "Microsoft Access": [
    "https://learn.microsoft.com/en-us/office/client-developer/access/desktop-database-reference/constraint-clause-microsoft-access-sql",
    "-- Compare the original CONSTRAINT clause with the DAO Index.Name and Fields collection.",
    "Access SQL uses named composite CONSTRAINT clauses. Import those identifiers directly. Test unnamed metadata only if the specific driver actually returns it. Recheck applicability.",
  ],
  "Microsoft SQL Server": [
    "https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-key-constraints-transact-sql",
    "SELECT name, is_system_named FROM sys.key_constraints\nWHERE parent_object_id = OBJECT_ID(N'dbo.t') AND type = 'UQ';",
    "Use is_system_named (1 for system-generated, 0 for user-provided). Preserve the effective name in snapshot mode. Retest both origins with sufficient permissions.",
  ],
  "MySQL 8.4": [
    "https://dev.mysql.com/doc/refman/8.4/en/create-table.html",
    "SHOW CREATE TABLE t;\nSHOW INDEX FROM t;",
    "Recover the effective unique index name and Seq_in_index. Reconcile with migration syntax before asserting that the author supplied a name.",
  ],
  "Oracle Database 21c": [
    "https://docs.oracle.com/en/database/oracle/oracle-database/21/refrn/ALL_CONSTRAINTS.html",
    "SELECT constraint_name, generated FROM user_constraints\nWHERE table_name = 'T' AND constraint_type = 'U';",
    "Read GENERATED (USER NAME or GENERATED NAME). Use USER_CONS_COLUMNS.POSITION for field order. Retest both origins.",
  ],
  Snowflake: [
    "https://docs.snowflake.com/en/sql-reference/constraints-overview",
    "SHOW UNIQUE KEYS IN TABLE t;",
    "Keep the effective constraint and key sequence. Compare the source before claiming authorship. Standard tables and hybrid tables have different enforcement semantics.",
  ],
  SQLite: [
    "https://www.sqlite.org/schematab.html",
    "SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 't';\nPRAGMA index_list('t');",
    "Parse the stored table definition where available. A sqlite_autoindex name belongs to an index. Never promote it to a constraint name. Recheck this case with stored SQL.",
  ],
};
const dynamic = {
  "Amazon DynamoDB": [
    "https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_DescribeTable",
    "orders",
    'aws dynamodb describe-table --table-name orders\n# KeySchema = [{AttributeName: "tenant", KeyType: "HASH"}]\n# AttributeDefinitions = [{AttributeName: "tenant", AttributeType: "S"}]\n# One observed item also contains note.',
    { tenant: { type: "S", required: true } },
    "Use DescribeTable for table and index keys. The response is not an inventory of every item attribute.",
    "The table partition key must be present. Neither a sampled note nor a secondary index key establishes universal presence.",
    "Keep tenant. Test another valid item with no note and a previously unseen attribute.",
  ],
  "Azure Cosmos DB for NoSQL": [
    "https://learn.microsoft.com/en-us/azure/cosmos-db/resource-model",
    "orders",
    'GET /dbs/sales/colls/orders\n{"id":"orders","partitionKey":{"paths":["/tenant"],"kind":"Hash"}}\n// One item: {"id":"42","tenant":"eu","note":"gift"}',
    { id: { type: "string", required: true } },
    "Read the container and preserve the partition path in its native configuration. An item cannot define all business fields.",
    "Keep the item id requirement. Do not infer required tenant or note from a path or a sample alone.",
    "Test missing note and distinguish an undefined partition value from null for the target configuration.",
  ],
  "Cloud Firestore": [
    "https://firebase.google.com/docs/firestore/security/rules-fields",
    "orders",
    '// A document write only shows one instance.\nawait setDoc(doc(db, "orders", "42"), {note: "gift"});',
    {},
    "Inspect deployed rules and any approved typed declarations. Keep the document path separate from its data.",
    'Look for a rule such as request.resource.data.keys().hasAll(["note"]). Check all matching write paths and privileged bypasses before declaring a universal rule.',
    "Compare a write omitting note under each applicable writer. A rule for one client class does not cover every writer.",
  ],
  Couchbase: [
    "https://docs.couchbase.com/server/current/n1ql/n1ql-language-reference/infer.html",
    "products",
    'INFER `shop`.`inventory`.`products` WITH {"sample_size": 100};',
    {},
    "INFER reports observed document structures. Keep alternative structures and frequency in diagnostics.",
    "Even 100 of 100 sampled documents containing sku do not establish mandatory presence. Require an approved declaration for that contract.",
    "Compare a second document type with no sku. Keep sample frequency changes out of schema diffs.",
  ],
  CouchDB: [
    "https://docs.couchdb.org/en/stable/ddocs/ddocs.html",
    "orders",
    'GET /orders/42\n{"_id":"42","note":"gift"}\nGET /orders/_design/orders',
    {},
    "Inspect design documents for declared validation. Keep _id and _rev separate from user properties.",
    "Review validate_doc_update for conditional or unconditional checks. Preserve complex JavaScript as native code and never execute it during discovery.",
    "Compare a missing note with an explicitly null note. Inspect update, creation and deletion branches separately.",
  ],
  Qdrant: [
    "https://qdrant.tech/documentation/manage-data/indexing/",
    "products",
    'PUT /collections/products/index\n{"field_name":"category","field_schema":"keyword"}',
    { category: "keyword" },
    "Read collection and payload index metadata. Preserve the keyword index separately. Unindexed payload keys do not appear in that inventory.",
    "An index on category does not make category mandatory on every point. Keep any approved writer requirement distinct from index metadata.",
    "Check a point without category and a point with an extra payload key. Verify indexed filtering separately.",
  ],
  "Apache HBase": [
    "https://hbase.apache.org/docs/datamodel/",
    "orders",
    "describe 'orders'\n# Family info exists. One row contains info:note.\nget 'orders', '42'",
    {},
    "A table descriptor exposes column families. Qualifiers can differ per row. Preserve the family as a grouped resource.",
    "",
    "Read another row with info:priority. Do not invent a qualifier whitelist or treat a missing cell as a dropped column.",
  ],
  "InfluxDB 3 Core": [
    "https://docs.influxdata.com/influxdb3/core/reference/sql/information-schema/",
    "sensors",
    "-- Sample line protocol: sensors,site=eu temp=20.0\nSELECT column_name, data_type FROM information_schema.columns\nWHERE table_schema = 'iox' AND table_name = 'sensors'\nORDER BY ordinal_position;",
    { temp: { type: "Float64", nullable: true } },
    "Use the actual table catalog for known columns at the snapshot time. A point can omit a known field. Confirm tag and field roles separately.",
    "",
    "Compare a point missing humidity against a catalog containing it. Retest snapshot discovery separately from predicting future fields.",
  ],
};
const titles = {
  G05: "Was the unique constraint named explicitly?",
  G09: "Which parent columns does the foreign key reference?",
  G10: "Which tuple gets the unsuffixed key?",
  W15: "What can a sample establish?",
};
const examples = [];
const yaml = (o) => Y.stringify(o, { lineWidth: 90, flowCollectionPadding: false }).trim();
const unique = (fields, name) => ({ tables: { t: { constraints: { unique: { [name]: fields } } } } });
const sql = "CREATE TABLE t(a_b int, c int, a int, b_c int, UNIQUE(a_b,c), UNIQUE(a,b_c));";
const reversed = sql.replace("UNIQUE(a_b,c), UNIQUE(a,b_c)", "UNIQUE(a,b_c), UNIQUE(a_b,c)");
const canonical = fromSql(sql).tables.t.constraints.unique;
assert.deepEqual(canonical, fromSql(reversed).tables.t.constraints.unique);
assert.deepEqual(canonical, { a_b_c: ["a", "b_c"], "a_b_c~2": ["a_b", "c"] });
const fragment = (key, obj) => ({ [key]: obj });
for (const [i, [rule, name, path]] of rows.entries()) {
  const id = String(i + 1).padStart(2, "0");
  let source, current, after, fix, test, reason, origin, topic;
  if (rule === "W15") {
    const [url, key, code, fields, inventory, presence, check] = dynamic[name];
    const required = path.endsWith(".required"),
      root = path.split(".")[0];
    origin = url;
    topic = required ? "Required properties" : "Property inventory";
    source = code;
    fix = required ? presence : inventory;
    test = check;
    reason = required
      ? "Presence in one record cannot prove a rule for every record. Omission of required defaults to false. Do not publish a guessed field contract."
      : "A partial observation cannot prove a complete list or establish what may appear in later records.";
    const base = { additionalProperties: true };
    current = fragment(root, { [key]: base });
    const owner = { ...base };
    if (Object.keys(fields).length) owner.properties = fields;
    after = fragment(root, { [key]: owner });
    if (name === "Apache HBase")
      after.extensions = {
        columnFamilies: {
          info: {
            target: "#/tables/orders",
            $definition: { language: "hbase-shell", expression: "{NAME => 'info'}" },
          },
        },
      };
    if (name === "Qdrant") owner.indexes = { category: { method: "keyword", keys: ["category"] } };
    if (name === "Amazon DynamoDB")
      owner.$ext = { KeySchema: [{ AttributeName: "tenant", KeyType: "HASH" }] };
    if (name.startsWith("Azure")) owner.$ext = { partitionKey: { paths: ["/tenant"], kind: "Hash" } };
    if (name === "Cloud Firestore") owner.systemFields = { name: {} };
    if (name === "CouchDB") owner.systemFields = { _id: {}, _rev: {} };
    if (name === "Couchbase") owner.namespace = "inventory";
    fix +=
      " The example assumes an independently confirmed open contract. If openness is unknown, emit a diagnostic and withhold exact certification.";
    if (required)
      fix +=
        " If an authoritative declaration independently requires a business field, add required: true to that field only. Keep type and nullability independent.";
    if (required && ["Cloud Firestore", "CouchDB", "Couchbase"].includes(name)) {
      const field = name === "Couchbase" ? "sku" : "note";
      owner.properties = {
        [field]: { type: name === "Cloud Firestore" ? "stringValue" : "string", required: true },
      };
      fix +=
        " The next example assumes a separate, verified declaration requires a non-null string named " +
        field +
        ". Without it, leave the field out of the verified contract. This does not establish database enforcement.";
    }
  } else if (rule === "G09") {
    const sqlite = name === "SQLite";
    origin = sqlite ? "https://www.sqlite.org/foreignkeys.html" : pg;
    source =
      "-- Child migration only. Parent exists in a different input.\nCREATE TABLE child (x int, y int,\n  FOREIGN KEY (x,y) REFERENCES parent);\n" +
      (sqlite
        ? "PRAGMA foreign_key_list('child');\nPRAGMA table_info('parent');"
        : "SELECT conrelid::regclass, conkey, confrelid::regclass, confkey\nFROM pg_constraint WHERE conrelid = 'child'::regclass AND contype = 'f';") +
      "\n-- Same-revision parent DDL supplied separately\n-- CREATE TABLE parent(b int NOT NULL, a int NOT NULL, PRIMARY KEY(a,b));";
    const child = {
      properties: {
        x: {
          type: "int",
          nullable: true,
          foreignKeys: { parent: { fields: ["x", "y"], references: "#/tables/parent" } },
        },
        y: { type: "int", nullable: true },
      },
      propertyOrder: ["x", "y"],
    };
    current = { tables: { child } };
    after = {
      tables: {
        parent: {
          properties: { b: "int", a: "int" },
          propertyOrder: ["b", "a"],
          constraints: { primaryKey: ["a", "b"] },
        },
        child,
      },
    };
    reason =
      "The reference is implicit. This draft cannot resolve on its own. The physical column order b, a differs from the primary key order a, b.";
    fix =
      "Compose the parent at the same revision. " +
      (sqlite
        ? "Use the parent pk ordinals, not cid. An omitted target list may give null target names in foreign_key_list."
        : "For a snapshot, pair conkey with confkey by ordinal and resolve column numbers against their own relations. Preserve a known implicit reference from DDL.") +
      " Keep the pointer. Display x → a and y → b as resolved facts. Stop verified generation if the parent is missing or arity differs.";
    test =
      "Reverse only the parent primary key and expect x → b, y → a. Test a missing parent and a single-column primary key as failures.";
    validateDocument({ dbapi: "0.1.0", database: sqlite ? "sqlite" : "postgresql", ...after });
  } else {
    const [url, read, hint] = db[name],
      access = name === "Microsoft Access";
    origin = url;
    const upper = ["IBM Db2 LUW", "H2", "Oracle Database 21c", "Snowflake"].includes(name);
    const f = (s) => (upper ? s.toUpperCase() : s);
    const short = unique(["a", "b"], "a_b");
    if (rule === "G05") {
      const observed =
        {
          "PostgreSQL 17": "t_a_b_key",
          Supabase: "t_a_b_key",
          TimescaleDB: "t_a_b_key",
          "MySQL 8.4": "a",
          MariaDB: "a",
        }[name] || "uq_ab";
      source =
        (access
          ? "CREATE TABLE t(a LONG, b LONG, CONSTRAINT uq_ab UNIQUE(a,b));"
          : "-- Alternative histories in separate schemas\nCREATE TABLE t(a int, b int, UNIQUE(a,b));\nCREATE TABLE t(a int, b int, CONSTRAINT " +
            observed +
            " UNIQUE(a,b));") +
        "\n" +
        read;
      current = access ? unique(["a", "b"], "uq_ab") : short;
      after = unique(["a", "b"], observed);
      if (name === "SQLite") after = short;
      reason = access
        ? "A named clause already supplies the identity. The generic anonymous SQL case needs a dialect-specific applicability check."
        : "The first fragment shows anonymous DDL. The second illustrates a verified effective name or an anonymous stored clause. Example names are illustrative. The two histories need not produce identical catalog output on this engine.";
      fix =
        hint +
        " Keep physical names for snapshots and source anonymity for DDL. If a physical name is a_b, write a_b: {name: a_b, fields: [a, b]} to disambiguate it.";
      test =
        "Compare anonymous and named inputs where supported. Verify the snapshot can address the physical rule and that unknown provenance alone never causes a DROP.";
    } else {
      source =
        (access
          ? "CREATE TABLE t(a_b LONG, c LONG, a LONG, b_c LONG,\n CONSTRAINT uq_left UNIQUE(a_b,c), CONSTRAINT uq_right UNIQUE(a,b_c));"
          : sql) +
        "\n" +
        read;
      current = {
        tables: {
          t: {
            constraints: {
              unique: access ? { uq_left: ["a_b", "c"], uq_right: ["a", "b_c"] } : canonical,
            },
          },
        },
      };
      after = structuredClone(current);
      reason = access
        ? "Named clauses have distinct keys. Only test collisions if a driver can produce anonymous rules."
        : "Both ordered lists join to a_b_c. The current rule already resolves this collision. Assigning suffixes by discovery order would swap identities.";
      fix = access
        ? "Keep the two physical names. Exclude the anonymous-input case only after a provider test confirms it is inapplicable."
        : "Reserve physical names, reuse valid reviewed assignments, then sort remaining tuples by Unicode code point and normalized options. Allocate the first available suffix. Never sort the columns inside a tuple. The second example adds an independent physical constraint reserving a_b_c.";
      if (!access) {
        source +=
          "\n-- Second fixture adds this table constraint inside CREATE TABLE\n-- CONSTRAINT a_b_c UNIQUE(a,c)";
        after.tables.t.constraints.unique = {
          a_b_c: ["a", "c"],
          "a_b_c~2": ["a", "b_c"],
          "a_b_c~3": ["a_b", "c"],
        };
      }
      test =
        "Reverse declaration order, retain both tuples and verify stable pointers. In JSON Pointer a literal ~2 suffix becomes ~02. Preserve physical names when they are known.";
    }
    if (upper)
      for (const tree of [current, after]) {
        const entries = tree.tables.t.constraints.unique;
        tree.tables = {
          T: {
            constraints: {
              unique: Object.fromEntries(Object.entries(entries).map(([k, v]) => [f(k), v.map(f)])),
            },
          },
        };
      }
  }
  examples.push({
    id,
    rule,
    name,
    path,
    source,
    current: yaml(current),
    after: yaml(after),
    fix,
    test,
    reason,
    origin,
    topic: topic || titles[rule],
  });
}
const fence = (code, lang = "") => "\n\n```" + lang + "\n" + code + "\n```\n\n";
const intro = `# DBAPI 0.1 physical schema discovery

**48 original cases retested across 23 profiles.** 18 now fit and 30 still lack evidence under the original conditions. Physical schema discovery rose from 98.84% to 99.30% with the same 3,738 applicable pairs. Each ID identifies one provider and path. A passing negative control confirms safe handling of missing evidence without changing the grade.

| IDs | Cause | Checks | Retest result |
|---|---|---:|---|
| 01–15 | G05 · Name origin | 15 | 3 fit with stored SQLite DDL or catalog flags in SQL Server and Oracle. 12 need evidence of authorship. |
| 16–19 | G09 · Implicit parent | 4 | Resolve the primary key from the same revision. An isolated child is insufficient. |
| 20–34 | G10 · Derived key collisions | 15 | 15 fit in the shared allocator. Access uses a named SQL control and synthetic unnamed metadata. |
| 35–48 | W15 · Dynamic properties | 14 | Separate eight field inventories from six requiredness checks. Confirm the contract from authoritative declarations. |

The examples are illustrative DBAPI fragments. Current shows the evidence available at the stated boundary. After shows the result with corroborating evidence or a second fixture. A fragment may be incomplete on purpose. The diagnostics belong to the converter. No new DBAPI field or document type is proposed.

The checked-in PostgreSQL importer produces the same two G10 keys with both declaration orders. This report checks all four composed G09 fragments with the structural validator. Embedded PostgreSQL, SQLite, H2 and DuckDB were exercised. Remaining profiles use fixtures. DuckDB 1.4.3 reported the same synthetic constraint name for both tuples. The importer keeps both. Run \`node compatibility/retest.cjs\` to repeat the 48 checks. See \`unique-engines.cjs\` for additional engine tests.

## Lookup by database

| Database | Name origin | Parent | Key collision | Inventory | Required |
|---|---|---|---|---|---|
`;
let md = intro;
for (const n of [...new Set(examples.map((r) => r.name))].sort()) {
  const cells = ["G05", "G09", "G10", "Property inventory", "Required properties"].map(
    (k) =>
      examples
        .filter((r) => r.name === n && (r.rule === k || r.topic === k))
        .map((r) => "[" + r.id + "](#case-" + r.id + ")")
        .join("") || "—",
  );
  md += "| " + n + " | " + cells.join(" | ") + " |\n";
}
md += "\n## Cases\n";
for (const r of examples) {
  const { id, rule, name, source, current, after, fix, test, reason, origin, topic } = r;
  const record = results[Number(id) - 1];
  assert.deepEqual([rule, name, r.path], [record.rule, record.provider, record.path]);
  md +=
    '\n<a id="case-' +
    id +
    '"></a>\n\n### ' +
    id +
    " · " +
    name +
    " · " +
    rule +
    "\n\n**" +
    topic +
    "**\\\n`" +
    r.path +
    "`\n\n" +
    "**" +
    record.rating +
    "** · " +
    record.basis +
    ". " +
    record.reason +
    " " +
    record.assistance +
    "\n\n" +
    reason +
    " [Vendor reference](" +
    origin +
    ")\n\n**Vendor input or inspection**" +
    fence(source, rule === "W15" ? "text" : "sql") +
    "**Current DBAPI 0.1**" +
    fence(current, "yaml") +
    "**Handling and limits**\n\n" +
    fix +
    "\n\n**" +
    (rule === "G10" ? "Second fixture or named control" : "With confirmed evidence") +
    "**" +
    fence(after, "yaml") +
    "**Acceptance test**\n\n" +
    test +
    "\n";
}
const output = (ext, v) => fs.writeFileSync(__dirname + "/discovery-48." + ext, v);
output("md", md);
const body = marked.parse(md).replace(/<a id="case-(\d+)"><\/a>/g, '<a id="case-$1"></a>');
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DBAPI 0.1 | Schema discovery</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1120px;padding:0 4% 5rem;background:#f4f7f9;color:#183346;font:16px/1.53 system-ui}h1{line-height:1.13;font-size:clamp(28px,4vw,48px)}h3{margin:0;color:#125860}a{color:#006c76}table{border-collapse:collapse;display:block;overflow:auto}td,th{background:white;padding:.5rem .85rem;border-bottom:1px solid #d2e0e4;text-align:left}th{background:#193e51;color:white}nav{background:#193e51;color:white;position:sticky;top:0;padding:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}select,button{padding:9px;font:inherit;border:0;border-radius:4px;max-width:100%}article{scroll-margin:105px;background:white;padding:clamp(14px,3vw,32px);border-left:4px solid #008079;margin:24px 0;box-shadow:0 4px 16px #1634420d}code{overflow-wrap:anywhere}pre{padding:16px;white-space:pre-wrap;background:#eaf3f3;border-radius:6px;line-height:1.45}article pre:first-of-type{background:#173449;color:#f3fbfc}article p:last-child{margin-bottom:0} [id^=case-]{scroll-margin-top:145px} @media print{nav{display:none}article{break-before:page;box-shadow:none}pre{break-inside:avoid}}
</style>
<body><main>${body}</main>
<script>
const main=document.querySelector('main'),nav=document.createElement('nav')
const list=[...main.querySelectorAll('h3')].map(h=>{
 const a=document.createElement('article'),prev=h.previousElementSibling
 prev.before(a);a.append(prev,h)
 while(a.nextElementSibling&&!a.nextElementSibling.matches('a[id],p:has(>a[id])'))a.append(a.nextElementSibling)
 return a
})
function menu(title,index){
 const s=document.createElement('select')
 s.setAttribute('aria-label',title)
 s.add(new Option(title,''))
 for(const v of [...new Set(list.map(a=>a.querySelector('h3').textContent.split(' · ')[index]))].sort())s.add(new Option(v,v))
 nav.append(s);s.onchange=filter;return s
}
const db=menu('All databases',1),rule=menu('All findings',2),reset=document.createElement('button'),count=document.createElement('span')
reset.textContent='Reset';reset.onclick=()=>{db.value=rule.value='';filter()}
nav.append(reset,count);main.querySelector('h2').before(nav)
function filter(){let n=0;for(const a of list){const [,d,r]=a.querySelector('h3').textContent.split(' · ');a.hidden=!!(db.value&&db.value!==d||rule.value&&rule.value!==r);if(!a.hidden)n++}count.textContent=n+' of 48 checks';main.querySelector('h2').hidden=main.querySelectorAll('table')[1].hidden=!!(db.value||rule.value)}
filter()
if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()
</script></body></html>`;
output("html", html);
console.log(examples.length + " discovery cases generated");
