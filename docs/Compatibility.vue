<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { parse, stringify } from 'yaml'
import profiles from './compatibility/profiles.json'
import paths from './compatibility/paths.json'
import findings from './compatibility/findings.json'
import limits from './compatibility/limits.json'
import { assess, aggregate, stages, scopes, grades, nativeExample } from './compatibility/model.mjs'

const files = import.meta.glob('../examples/*/schema.dbapi.yaml', { eager: true, query: '?raw', import: 'default' })
const examples = Object.fromEntries(Object.entries(files).map(([path, yaml]) => [path.split('/').at(-2), yaml]))
const descriptions = {
  Schema: 'Physical database objects, their properties and constraints.',
  API: 'Application contracts, bindings, key patterns and lifecycle intent.',
  Deployment: 'Selected cases involving external registrations, validation and write behavior.'
}
const percent = value => value == null ? 'NA' : (100 * value).toFixed(2) + '%'
const scope = ref('Schema')
const query = ref('')
const mode = ref('all')
const selected = ref('postgresql')
const field = ref('')
const gapsOnly = ref(false)
const all = computed(() => assess(profiles, paths, scope.value))
const scores = computed(() => aggregate(all.value))
const matches = computed(() => all.value.filter(p => {
  if (mode.value === 'adapter' && !p.adapter) return false
  if (mode.value === 'gaps' && !p.rows.some(r => r.rule)) return false
  return [p.name, p.id, p.summary, limits[p.id], ...p.rows.map(r => r.path)].join(' ').toLowerCase().includes(query.value.toLowerCase().trim())
}))
const current = computed(() => matches.value.find(p => p.id === selected.value) ?? matches.value[0])
const schema = computed(() => parse(examples[current.value.id]))
const operation = computed(() => Object.entries(schema.value.operations)[0])
const command = computed(() => nativeExample(operation.value[1].command, schema.value.keyPatterns?.Cart))
const snippet = computed(() => stringify({ operations: Object.fromEntries([operation.value]) }, { lineWidth: 0 }))
const issues = computed(() => [...new Set(current.value.rows.map(row => row.rule).filter(Boolean))])
const rows = computed(() => current.value.rows.filter(row =>
  (!gapsOnly.value || row.rule) && row.path.toLowerCase().includes(field.value.trim().toLowerCase())))
function reset() { query.value = ''; mode.value = 'all' }
function sync() {
  const id = location.hash.slice(1)
  if (profiles.some(p => p.id === id)) { reset(); selected.value = id }
}
function select(id) {
  selected.value = id
  history.replaceState(history.state, '', '#' + id)
}
watch([current, scope], () => { field.value = ''; gapsOnly.value = false })
onMounted(() => { sync(); window.addEventListener('hashchange', sync) })
onUnmounted(() => window.removeEventListener('hashchange', sync))
</script>

<template>
  <main class="compat">
    <header>
      <div>
        <small>DBAPI 0.1 · {{ profiles.length }} profiles</small>
        <h1>Database compatibility</h1>
        <p>Compare what the format can describe, what a database can reveal and what a generator could recreate.</p>
      </div>
      <a :href="withBase('/adapters.html')">Native adapters ↗</a>
    </header>
    <div class="toolbar">
      <div class="switch" aria-label="Assessment scope" role="group">
        <button v-for="group in scopes" :key="group" :aria-pressed="scope === group" @click="scope = group">{{ group }}</button>
      </div>
      <p>{{ descriptions[scope] }}</p>
    </div>
    <div class="totals">
      <section v-for="(score, i) in scores" :key="i">
        <h2>{{ stages[i] }}</h2>
        <strong>{{ percent(score.fit) }}</strong>
        <p>{{ score.passed.toLocaleString('en-US') }} / {{ score.total.toLocaleString('en-US') }} cases · {{ score.total - score.passed }} gaps</p>
      </section>
    </div>
    <details class="method">
      <summary>Weighted design fit across all profiles · How to read these numbers</summary>
      <p>These are design assessments of DBAPI 0.1. A passing case means the format can support the scenario. Only PostgreSQL, ClickHouse and Redis have native adapters, each with a limited input range. No percentage measures live database success.</p>
      <p>Each database score counts applicable checks graded native, expression or extension as passes. NA means the case does not apply. The headline weights PostgreSQL at 60% and distributes 40% across the other profiles using project weights. Each measure renormalizes over applicable databases. The counts are unweighted. Search only changes the list below.</p>
      <p>Discovery assumes the available database or schema input alone. The assessment excludes caller-only rules and release metadata from discovery. Deployment focuses on difficult external dependencies. A supported binding still requires verification on the target.</p>
    </details>
    <div class="explorer">
      <aside>
        <input type="search" v-model="query" placeholder="Search database, feature or path" aria-label="Search profiles">
        <div class="filters">
          <span aria-live="polite">{{ matches.length }} of {{ profiles.length }}</span>
          <select v-model="mode" aria-label="Filter profiles">
            <option value="all">All profiles</option>
            <option value="adapter">Native adapters</option>
            <option value="gaps">With gaps</option>
          </select>
        </div>
        <div class="list">
          <button v-for="p in matches" :key="p.id" :data-provider="p.id"
            :aria-pressed="p.id === current.id" @click="select(p.id)">
            <span>{{ p.name }}<small v-if="p.adapter">Adapter</small></span>
            <span>{{ percent(p.scores[1].fit) }} discovery</span>
          </button>
        </div>
        <button v-if="!matches.length" class="reset" @click="reset">Clear filters</button>
      </aside>

      <article v-if="current" :key="current.id">
        <div class="title">
          <h2>{{ current.name }}</h2>
          <span>{{ current.adapter ? 'Native adapter' : 'Specification only' }}</span>
        </div>
        <p>{{ current.summary }}</p>
        <div class="scores">
          <div v-for="(score,i) of current.scores" :key="i">
            <span>{{ stages[i] }}</span>
            <strong>{{ percent(score.fit) }}</strong>
            <small>{{ score.total ? score.passed + ' / ' + score.total + ' checks' : 'No applicable checks' }}</small>
          </div>
        </div>
        <h3>Limitations</h3>
        <p>{{ limits[current.id] }}</p>
        <ul v-if="issues.length">
          <li v-for="rule in issues" :key="rule">{{ findings[rule] }}</li>
        </ul>
        <p v-else>{{ current.rows.length ? 'All assessed checks in this scope fit the specification.' : 'No checks apply to this profile in this scope.' }}</p>
        <details class="matrix">
          <summary>{{ scope }} checks ({{ current.rows.length }}) · Project weight {{ percent(current.weight) }}</summary>
          <div class="toolbar">
            <input v-model="field" placeholder="Filter by path" type="search" aria-label="Filter by path">
            <label><input v-model="gapsOnly" type="checkbox"> Only gaps</label>
          </div>
          <p>Each column shows how the check fits. Native means a built-in DBAPI field. Expression and extension fits require vendor syntax.</p>
          <div class="scroll" tabindex="0">
            <table>
              <thead><tr><th>Path</th><th v-for="stage in stages" :key="stage">{{ stage }}</th></tr></thead>
              <tbody>
                <tr v-for="row in rows" :key="row.path">
                  <th scope="row">{{ row.path }}<p v-if="row.rule">{{ findings[row.rule] }}</p></th>
                  <td v-for="(mark, i) in row.marks" :key="i" :data-mark="mark">{{ grades[mark] }}</td>
                </tr>
              </tbody>
            </table>
            <p v-if="!rows.length">No matching checks.</p>
          </div>
        </details>
        <div class="title">
          <h3>Native query · {{ operation[1].command.language }}</h3>
          <a :href="current.url" target="_blank" rel="noopener noreferrer">Engine reference ↗</a>
        </div>
        <pre><code>{{ command }}</code></pre>
        <p>Examples retain statement placeholders and use sample inputs for structured requests.</p>
        <div class="title">
          <h3>DBAPI operation</h3>
          <a :href="withBase('/examples.html#' + current.id)">Full schema →</a>
        </div>
        <pre><code>{{ snippet }}</code></pre>
        <details>
          <summary>View complete {{ current.name }} declaration</summary>
          <pre><code>{{ examples[current.id] }}</code></pre>
        </details>
      </article>
      <article v-else>No profiles match these filters.</article>
    </div>
  </main>
</template>

<style scoped>
.compat{--edge:var(--vp-c-divider);--accent:var(--vp-c-brand-1);--quiet:var(--vp-c-text-2);--soft:var(--vp-c-bg-soft);max-width:1220px;margin:auto;padding:48px 24px 80px;font-size:14px;line-height:1.55}
header,.title,.filters,.toolbar,.list button span:first-child{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
small,.scores span,.filters,.list button span+span{font-size:12px;color:var(--quiet)}
header small,.list small{color:var(--accent);font-weight:600;letter-spacing:.04em}
h1,h2,h3,strong{font-weight:650;line-height:1.3}
h1{font-size:clamp(28px,4vw,40px);margin:7px 0;letter-spacing:-.035em}
h2{font-size:24px;letter-spacing:-.02em}
h3{font-size:16px}
p{color:var(--quiet);margin:6px 0}
a,summary,.reset{color:var(--accent);font-weight:550;cursor:pointer}
a:hover,.reset:hover{text-decoration:underline}
.toolbar{justify-content:flex-start;gap:16px;margin:26px 0 16px}
.switch{padding:4px;background:var(--soft);border-radius:10px;display:flex}
.switch button{padding:6px 14px;border-radius:7px;font-weight:550}
.switch button[aria-pressed=true]{background:var(--vp-c-bg);color:var(--accent);box-shadow:0 1px 4px #0001}
.totals,.scores{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.totals section,aside,article,.scores{border:1px solid var(--edge);border-radius:12px;padding:20px;min-width:0}
.totals section{background:var(--soft);border-color:transparent}
.totals h2{font-size:15px;letter-spacing:0}
strong{font-variant-numeric:tabular-nums;display:block;font-size:32px;letter-spacing:-.035em;margin-top:6px}
.totals p{margin:0}
.method{margin:14px 0 30px}
.explorer{display:grid;grid-template-columns:310px minmax(0,1fr);gap:22px;align-items:start}
aside{padding:14px;position:sticky;top:calc(var(--vp-nav-height,64px) + 10px)}
input[type=search],select{border:1px solid var(--edge);background:var(--vp-c-bg);border-radius:7px;padding:8px 10px;color:var(--vp-c-text-1);width:100%;min-width:0}
.filters{padding:10px 0}
select{appearance:auto;width:auto;padding:5px}
.list{overflow:auto;max-height:min(65vh,700px)}
.list button{display:block;width:100%;text-align:left;padding:10px 12px;border-radius:7px;font-weight:550}
.list button span+span{font-weight:400}
.list button:hover{background:var(--soft)}
.list button[aria-pressed=true],.title span{background:var(--vp-c-brand-soft);color:var(--accent)}
.title span{border-radius:20px;padding:4px 12px;font-size:12px;font-weight:600}
.scores{margin:18px 0 22px;padding:14px 18px}
.scores strong{font-size:22px}
ul{list-style:disc;padding-left:22px;margin-top:12px}
li{margin:5px 0}
article details{padding:14px 0;border-top:1px solid var(--edge);margin-top:16px}
.matrix{border-bottom:1px solid var(--edge)}
.matrix .toolbar{margin:14px 0}
.matrix input[type=search]{max-width:240px}
.scroll,pre{overflow:auto;max-height:440px}
table{width:100%;border-spacing:0;border-collapse:separate;font-size:12px}
td,th{text-align:left;border-bottom:1px solid var(--edge);padding:9px 6px}
thead th{position:sticky;top:0;background:var(--soft)}
tbody th{font-family:var(--vp-font-family-mono);overflow-wrap:anywhere;min-width:155px;font-weight:400}
th p{font-family:var(--vp-font-family-base)}
[data-mark=F]{color:var(--vp-c-danger-1);font-weight:600}
[data-mark="-"]{color:var(--vp-c-text-3)}
.title:not(:first-child){margin:24px 0 10px}
pre{font:13px/1.65 var(--vp-font-family-mono);padding:16px;border-radius:8px;background:var(--vp-code-block-bg,var(--soft));margin:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}
:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
@media(max-width:850px){
  .explorer{grid-template-columns:minmax(0,1fr)}
  aside{position:static}
  .list{max-height:200px}
}
@media(max-width:620px){
  .compat{padding:22px 14px 54px}
  article,aside{padding:12px}
  .scores,.totals{gap:4px}
  .totals section,.scores{padding:10px 6px}
  .totals h2,.totals p,.scores span,.scores small{font-size:10px;overflow-wrap:anywhere}
  strong,.scores strong{font-size:clamp(15px,4.4vw,21px)}
  .switch button{padding:6px 10px}
  .toolbar{gap:6px;margin:14px 0}
}
</style>
