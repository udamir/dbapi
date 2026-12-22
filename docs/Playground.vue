<script setup>
import { ref, computed } from "vue";
import { parse, stringify } from "yaml";
import { expand, compact } from "../packages/tools/src/internal/compact.mjs";
import * as pg from "../packages/tools/src/adapters/postgresql.ts";
import * as ch from "../packages/tools/src/adapters/clickhouse.ts";
import * as redisAdapter from "../packages/tools/src/adapters/redis.ts";
import redis from "./samples/redis.redis?raw";
const adapters = {postgresql:pg,clickhouse:ch,redis:redisAdapter};
const label = computed(()=>dialect.value==="redis"?"Redis":"SQL");
import postgresql from "./samples/postgresql.sql?raw";
import clickhouse from "./samples/clickhouse.sql?raw";
import composite from "./samples/composite.sql?raw";
import "./workbench.css";
const samples = { postgresql, clickhouse, redis };
const dialect = ref("postgresql"),
  sql = ref(""),
  yaml = ref(""),
  error = ref(""),
  status = ref("");
function switchForm(expanded) {
  try {
    const doc = expand(parse(yaml.value, { maxAliasCount: 0 }));
    if (doc?.dbapi !== "0.1.0") throw Error("Expected DBAPI 0.1.0");
    yaml.value = stringify(expanded ? doc : compact(doc), { lineWidth: 0 });
    status.value = expanded ? "Expanded DBAPI declarations" : "Compacted DBAPI declarations";
    error.value = "";
  } catch (e) {
    error.value = e.message;
  }
}
function convert(reverse) {
  try {
    if (reverse) {
      const doc = parse(yaml.value, { maxAliasCount: 0 });
      if ((doc?.database?.type ?? doc?.database) !== dialect.value) throw Error("Choose the matching dialect.");
      sql.value = adapters[dialect.value].write(expand(doc));
    } else yaml.value = stringify(adapters[dialect.value].read(sql.value), { lineWidth: 0 });
    error.value = "";
    status.value = reverse ? label.value+" generated from DBAPI" : "DBAPI generated from the supplied "+label.value+" only";
  } catch (e) {
    error.value = e.message;
  }
}
function reset(useComposite = false) {
  sql.value = useComposite ? composite : samples[dialect.value];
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
    <small>DBAPI 0.1.0 &nbsp; / &nbsp; Converter playground</small>
    <h1>Convert a schema</h1>
    <p>
      Edit either pane, then choose which direction to convert. The input stays in your browser and never
      runs.
    </p>
    <div class="bar">
      <select aria-label="Dialect" v-model="dialect" @change="reset()">
        <option value="postgresql">PostgreSQL</option>
        <option value="clickhouse">ClickHouse</option>
        <option value="redis">Redis</option>
      </select>
      <button @click="reset()">Reset example</button>
      <button v-if="dialect === 'postgresql'" @click="reset(true)">Load composite key example</button><span class="space" />
      <button class="primary" @click="convert(false)">{{label}} → DBAPI</button
      ><button @click="convert(true)">DBAPI → {{label}}</button>
    </div>
    <div class="panes">
      <section v-for="(pane, i) in [label, 'DBAPI · YAML']" :key="pane">
        <header>
          {{ pane }}
          <span class="space" />
          <template v-if="i">
            <button @click="switchForm(false)">Compact</button>
            <button @click="switchForm(true)">Expand</button>
          </template>
          <button @click="copy(i ? yaml : sql)">Copy</button>
        </header>
        <textarea
          v-if="i === 0"
          v-model="sql"
          :aria-label="pane"
          spellcheck="false"
          @input="status = label + ' edited'"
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
      See the <a href="./adapters">adapter limits</a>. Switching dialects reloads the
      sample. Compact and Expand reformat the current YAML and discard comments. Use the CLI for document validation and round-trip checks.
    </p>
  </main>
</template>
