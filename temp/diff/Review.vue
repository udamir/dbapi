<script setup>
import { onMounted, onBeforeUnmount, ref } from "vue";
import { parse } from "yaml";
import { normalize } from "../../packages/tools/src/normalize.ts";
import pg1 from "../../packages/flyway/test/fixtures/postgresql/v1.dbapi.yaml?raw";
import pg2 from "../../packages/flyway/test/fixtures/postgresql/head.dbapi.yaml?raw";
import ch1 from "../../packages/flyway/test/fixtures/clickhouse/v1.dbapi.yaml?raw";
import ch2 from "../../packages/flyway/test/fixtures/clickhouse/head.dbapi.yaml?raw";
import lbPg1 from "../../packages/liquibase/test/versions/postgresql.v1.yaml?raw";
import lbPg2 from "../../packages/liquibase/test/versions/postgresql.v2.yaml?raw";
import lbCh1 from "../../packages/liquibase/test/versions/clickhouse.v1.yaml?raw";
import lbCh2 from "../../packages/liquibase/test/versions/clickhouse.v2.yaml?raw";
import "api-diff-viewer/style.css";
import "../../docs/workbench.css";
const samples = { postgresql: [pg1, pg2], clickhouse: [ch1, ch2], lbPostgresql: [lbPg1, lbPg2], lbClickhouse: [lbCh1, lbCh2] };
const dialect = ref("postgresql"),
  container = ref(),
  items = ref([]),
  pointer = ref(""),
  filter = ref(""),
  summary = ref({}),
  error = ref(""),
  mode = ref("side-by-side");
const before = ref(pg1),
  after = ref(pg2);
let viewer,
  DiffViewer,
  closed = false;
function render() {
  try {
    const args = [before.value, after.value].map((source) =>
      normalize(parse(source, { maxAliasCount: 0 })),
    );
    if (!args.every((d) => d?.dbapi)) throw Error("Expected two composed DBAPI documents");
    viewer?.destroy();
    error.value = "";
    filter.value = "";
    pointer.value = "";
    items.value = [];
    summary.value = {};
    viewer = new DiffViewer(container.value, ...args, {
      mode: mode.value,
      format: "yaml",
      dark: document.documentElement.classList.contains("dark"),
      useWorker: true,
    });
    viewer.on("ready", ({ summary: s, errors }) => {
      summary.value = s;
      items.value = viewer.getDbApiOutline();
      error.value = errors.map((e) => e.message).join(" · ");
    });
    viewer.on("error", (e) => (error.value = e.message));
  } catch (e) {
    error.value = e.message;
  }
}
function select() {
  [before.value, after.value] = samples[dialect.value];
  render();
}
onMounted(async () => {
  if (innerWidth < 740) mode.value = "inline";
  DiffViewer = (await import("api-diff-viewer")).DiffViewer;
  if (!closed) render();
});
onBeforeUnmount(() => {
  closed = true;
  viewer?.destroy();
});
function jump(p) {
  if (p && !viewer.goToPointer(p)) error.value = "Cannot open " + p + " in this document";
}
</script>
<template>
  <main class="bench">
    <small>DBAPI 0.1.0 &nbsp; / &nbsp; Change review</small>
    <h1>Compare revisions</h1>
    <p>
      Explore Flyway and Liquibase snapshots or paste two composed documents. Review expands compact declarations before comparing them. Check the discovery scope before treating missing objects as deletions.
    </p>
    <details>
      <summary>Edit revisions</summary>
      <div class="panes">
        <textarea v-model="before" aria-label="Before" /><textarea
          v-model="after"
          aria-label="After"
        />
      </div>
      <button class="primary" @click="render">Compare</button>
    </details>
    <div class="bar">
      <select v-model="dialect" aria-label="Sample" @change="select">
        <option value="postgresql">PostgreSQL · Flyway</option>
        <option value="clickhouse">ClickHouse · Flyway</option>
        <option value="lbPostgresql">PostgreSQL · Liquibase</option>
        <option value="lbClickhouse">ClickHouse · Liquibase</option>
      </select>
      <select v-model="mode" aria-label="Layout" @change="viewer.setMode(mode)">
        <option value="side-by-side">Side by side</option>
        <option value="inline">Inline</option>
      </select>
      <select
        v-model="filter"
        aria-label="Severity"
        @change="viewer.setFilters(filter ? [filter] : [])"
      >
        <option value="">All changes ({{ summary.total ?? 0 }})</option>
        <option
          v-for="t in [
            'breaking',
            'risky',
            'non-breaking',
            'annotation',
            'deprecated',
            'unclassified',
          ]"
          :key="t"
        >
          {{ t }}
        </option>
      </select>
      <span class="space" />
      <button @click="viewer.navigation.goToPrevChange()">← Previous</button
      ><button @click="viewer.navigation.goToNextChange()">Next →</button>
    </div>
    <div class="bar">
      <select v-model="pointer" aria-label="Declaration" @change="jump(pointer)">
        <option value="">Jump to declaration</option>
        <option v-for="i in items" :value="i.pointer" :key="i.pointer">
          {{ i.pointer }} · {{ i.changes }}
        </option>
      </select>
      <button
        v-for="p in items.find((i) => i.pointer === pointer)?.references || []"
        :key="p"
        @click="jump(p)"
      >
        ↗ {{ p }}
      </button>
    </div>
    <p role="status">
      {{ summary.breaking ?? 0 }} breaking · {{ summary.risky ?? 0 }} risky ·
      {{ summary.nonBreaking ?? 0 }} non-breaking
    </p>
    <p v-if="error" role="alert" class="issue">{{ error }}</p>
    <div ref="container" class="comparison" />
  </main>
</template>
