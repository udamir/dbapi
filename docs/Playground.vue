<script setup>
import { ref } from "vue";
import { parse, stringify } from "yaml";
import { fromSql, toSql } from "../lib/sql.mjs";
import postgresql from "./samples/postgresql.sql?raw";
import clickhouse from "./samples/clickhouse.sql?raw";
import "./workbench.css";
const samples = { postgresql, clickhouse };
const dialect = ref("postgresql"),
  sql = ref(""),
  yaml = ref(""),
  error = ref(""),
  status = ref("");
function convert(reverse) {
  try {
    if (reverse) {
      const doc = parse(yaml.value, { maxAliasCount: 0 });
      if (doc?.database?.type !== dialect.value) throw Error("Choose the matching SQL dialect.");
      sql.value = toSql(doc);
    } else yaml.value = stringify(fromSql(sql.value, dialect.value), { lineWidth: 0 });
    error.value = "";
    status.value = reverse ? "SQL generated from DBAPI" : "DBAPI generated from the supplied SQL only";
  } catch (e) {
    error.value = e.message;
  }
}
function reset() {
  sql.value = samples[dialect.value];
  convert(false);
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    status.value = "Copied to clipboard";
  } catch {
    error.value = "Clipboard unavailable. Select the text to copy it.";
  }
}
reset();
</script>
<template>
  <main class="bench">
    <small>DBAPI 0.1.0 &nbsp; / &nbsp; SQL playground</small>
    <h1>Convert a schema</h1>
    <p>
      Edit either pane, then choose which direction to convert. SQL stays in your browser and never
      runs.
    </p>
    <div class="bar">
      <select aria-label="Dialect" v-model="dialect" @change="reset">
        <option value="postgresql">PostgreSQL</option>
        <option value="clickhouse">ClickHouse</option>
      </select>
      <button @click="reset">Reset example</button><span class="space" />
      <button class="primary" @click="convert(false)">SQL → DBAPI</button
      ><button @click="convert(true)">DBAPI → SQL</button>
    </div>
    <div class="panes">
      <section v-for="(label, i) in ['SQL', 'DBAPI · YAML']" :key="label">
        <header>{{ label }}<button @click="copy(i ? yaml : sql)">Copy</button></header>
        <textarea
          v-if="i === 0"
          v-model="sql"
          aria-label="SQL"
          spellcheck="false"
          @input="status = 'SQL edited'"
        />
        <textarea
          v-else
          v-model="yaml"
          aria-label="DBAPI"
          spellcheck="false"
          @input="status = 'DBAPI edited'"
        />
      </section>
    </div>
    <p role="status" :class="{ issue: error }">{{ error || status }}</p>
    <p>
      Uses the <a href="./guide#static-sql">static SQL profile</a>. Switching dialects reloads the
      sample. Run the CLI for full document validation.
    </p>
  </main>
</template>
