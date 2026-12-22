// Run from any directory with node compatibility/audit-examples.cjs.
// These are declaration fragments. No supplied command or DDL is executed.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parse } = require("yaml");
const Ajv = require("ajv/dist/2020");
const schema = require("../dbapi.schema.json");
const { validateDocument } = require("../lib/validate.cjs");
const check = new Ajv({ strict: true, ownProperties: true, allErrors: true }).compile(schema);
const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");

const providerNames = {
  "Amazon Redshift":"redshift", "IBM Db2 LUW":"db2", "Microsoft Access":"access",
  "Microsoft SQL Server":"sqlserver", "MySQL 8.4":"mysql", "Oracle Database 21c":"oracle",
  "PostgreSQL 17":"postgresql", "Amazon DynamoDB":"dynamodb", "Apache HBase":"hbase",
  "Azure Cosmos DB for NoSQL":"cosmosdb", "Cloud Firestore":"firestore", "InfluxDB 3 Core":"influxdb",
};
function provider(section, rule, body) {
  const name = section.split(" · ")[1];
  if (/^\d+ · /.test(section)) return providerNames[name] ?? name.toLowerCase();
  if (/language: hbase-shell/.test(body)) return "hbase";
  if (/language: line-protocol/.test(body)) return "influxdb";
  if (/language: cql/.test(body)) return "cassandra";
  return ({
    G03:"sqlserver", G06:"mongodb", G07:"mongodb", G08:"mongodb", G12:"dynamodb",
    G13:"cassandra", G14:"clickhouse", G15:"neo4j", G17:"dynamodb", G20:"sqlite",
    G21:"sqlite", G22:"sqlite", W12:"sqlite", W13:"redis", W14:"redis",
    W15:"dynamodb", W16:"dynamodb",
  })[rule] ?? "postgresql";
}
function wrap(fragment, type) {
  // A command-only snippet leaves the operation's reads to the containing
  // declaration. Never supply missing reads on an actual operation example.
  if (fragment.command) fragment = {operations:{sample:{reads:["#/tables/orders"],...fragment}}};
  if (fragment.properties || fragment.indexes) fragment = {tables:{sample:fragment}};
  const language = ({
    mongodb:"mongo", dynamodb:"json", cosmosdb:"json", neo4j:"cypher", cassandra:"cql",
    hbase:"hbase-shell", influxdb:"line-protocol", redis:"resp",
  })[type] ?? "sql";
  return {dbapi:"0.1.0", database:{type,language}, ...fragment};
}
function context(doc, rule, body) {
  // Supply only surrounding objects that these independent excerpts assume.
  // Never synthesize a parent for a G09 child or change authored constraints.
  for (const name of ["events","orders","sensors","archive"]) {
    if (body.includes("#/tables/"+name) || body.includes("FROM "+name))
      (doc.tables ??= {})[name] ??= {properties:{id:"bigint",tick:"integer"}};
  }
  if (body.includes("#/collections/orders")) (doc.collections ??= {}).orders ??= {additionalProperties:true};
  if (body.includes("#/extensions/validators/Amount"))
    ((doc.extensions ??= {}).validators ??= {}).Amount ??= {
      $definition:{language:"json",expression:{type:"object"}},
    };
  for (const name of ["parent","p"]) {
    if (rule !== "G09" && body.includes("#/tables/"+name+"/properties/")) {
      (doc.tables ??= {})[name] ??= {
        properties:{a:"int",b:"int"}, constraints: rule === "G21"
          ? {unique:{a_a:["a","a"]}} : {primaryKey:["a","b"]},
      };
    }
  }
}
function deliberate(rule, doc) {
  if (rule === "G09" && doc.tables?.child && !doc.tables.parent) return /Unresolved #\/tables\/parent/;
  if (rule === "G07" && doc.collections?.orders?.indexes?.all_fields?.keys)
    return /unknown local property \$\*\*/;
  if (rule === "G15" && doc.tables?.sample?.indexes?.ix?.method === "lookup")
    return /invalid index keys/;
}

const total = {blocks:0,comments:0,structural:0,rejectedHistory:0,historyOnly:0,semantic:0,negative:0};
for (const file of fs.readdirSync(__dirname).filter(f => f.endsWith(".md")).sort()) {
  const text = read(file);
  const history = file === "foreign-key-options.md";
  for (const match of text.matchAll(/^```(?:yaml|json)\r?\n([\s\S]*?)^```/gm)) {
    const body = match[1], before = text.slice(0,match.index);
    const section = before.split(/^#{2,3} /m).at(-1).split("\n")[0];
    const rule = section.match(/\b[GW]\d\d/)?.[0];
    const label = file + ":" + before.split("\n").length + " " + section;
    total.blocks++;
    if (!body.replace(/^\s*#.*$/gm,"").trim()) {
      total.comments++;
      continue;
    }
    const fragment = parse(body,{maxAliasCount:0});
    const doc = wrap(fragment,provider(section,rule,body));
    const valid = check(doc);
    // Only the historical comparison uses superseded distributed, parallel
    // and tuple forms. A new failure in any other fragment is a regression.
    if (history && /\b(fieldOrder|pairs):|references:\s*\[/.test(body)) {
      assert(!valid, label+" should reject the historical syntax");
      total.rejectedHistory++;
      continue;
    }
    assert(valid,label+" "+JSON.stringify(check.errors));
    total.structural++;
    if (history) {
      total.historyOnly++;
      continue;
    }
    context(doc,rule,body);
    const expected = deliberate(rule,doc);
    if (expected) {
      assert.throws(() => validateDocument(doc),expected,label);
      total.negative++;
    } else {
      assert.doesNotThrow(() => validateDocument(doc),label);
      total.semantic++;
    }
  }
}
assert.equal(total.rejectedHistory,16,"Check the historical foreign key comparison");
assert.equal(total.negative,8,"Expected six pending G09 cases and the G07 and G15 rejected indexes");
assert.equal(total.structural,total.semantic+total.negative+total.historyOnly);
assert.equal(total.blocks,total.structural+total.rejectedHistory+total.comments);
console.log("DBAPI compatibility illustration audit",total);
