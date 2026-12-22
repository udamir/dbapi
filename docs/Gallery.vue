<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { parse, stringify } from 'yaml'
import { expand, compact } from '../packages/tools/src/internal/compact.mjs'
import './workbench.css'

const files = import.meta.glob('../examples/*/schema.dbapi.yaml', { eager: true, query: '?raw', import: 'default' })
const schemas = Object.fromEntries(Object.entries(files).map(([path, yaml]) => [path.split('/').at(-2), yaml]))
const names = Object.keys(schemas).sort()
const selected = ref('postgresql')
const form = ref('source')
const doc = computed(() => expand(parse(schemas[selected.value], { maxAliasCount: 0 })))
const source = computed(() => form.value === 'source' ? schemas[selected.value]
  : stringify(form.value === 'expanded' ? doc.value : compact(doc.value), { lineWidth: 0 }))
const groups = computed(() => Object.entries(doc.value).filter(([key]) => !['dbapi','info','database'].includes(key)))
const filename = computed(() => selected.value + '.dbapi.yaml')
const status = ref('')
const code = ref()
function sync(){
  const target = location.hash.slice(1)
  selected.value = Object.hasOwn(schemas, target) ? target : 'postgresql'
  if(code.value) code.value.scrollTop = 0
  status.value = ''
}
onMounted(() => { sync(); window.addEventListener('hashchange',sync) })
onUnmounted(() => window.removeEventListener('hashchange',sync))
function choose(e){
  location.hash = e.target.value
  sync()
}
function download(){
  const url = URL.createObjectURL(new Blob([source.value], {type:'application/yaml'}))
  const a = document.createElement('a')
  a.href = url
  a.download = filename.value
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function copy(){
  try { await navigator.clipboard.writeText(source.value); status.value='YAML copied.' }
  catch { code.value.select(); status.value='Use the keyboard to copy the selection.' }
}
function jump(key){
  const pos = source.value.indexOf('\n'+key+':') + 1
  const area = code.value
  area.focus()
  area.setSelectionRange(pos,pos+key.length)
  area.scrollTop = source.value.slice(0,pos).split('\n').length * parseFloat(getComputedStyle(area).lineHeight) - 36
}
</script>
<template>
  <main class="bench">
    <small>DBAPI 0.1.0 &nbsp; / &nbsp; {{names.length}} providers</small>
    <h1>Database examples</h1>
    <p>Explore a complete example for each provider. Use expanded YAML to see the paths used by references and change review. Copy and download use the selected form.</p>
    <div class="bar">
      <select aria-label="Database example" :value="selected" @change="choose">
        <option v-for="name in names" :key="name" :value="name">{{name}}</option>
      </select>
      <select aria-label="Declaration form" v-model="form" @change="status='';code.scrollTop=0">
        <option value="source">Source YAML</option>
        <option value="compact">Compact YAML</option>
        <option value="expanded">Expanded YAML</option>
      </select>
      <span class="space" />
      <button @click="copy">Copy YAML</button>
      <button class="primary" @click="download">Download YAML</button>
    </div>
    <div class="gallery">
      <aside>
        <h2>{{ doc.info?.title ?? doc.database.type }}</h2>
        <p>{{doc.database.type}} {{doc.database.version}} · {{doc.database.language || 'provider language'}}</p>
        <button v-for="[key,group] in groups" :key="key" @click="jump(key)">{{key}} <span>{{Object.keys(group).length}}</span></button>
      </aside>
      <textarea ref="code" readonly aria-label="Example YAML" spellcheck="false" :value="source" />
    </div>
    <p role="status">{{status}}</p>
    <p>These are authored examples. SQL import and generation support a <a href="./adapters">narrower set of declarations</a>. See the <a href="./spec#discovery-from-approved-declarations">discovery rules</a> for facts that require separate evidence.</p>
  </main>
</template>
<style scoped>
.gallery{display:grid;grid-template-columns: minmax(210px,25%) 1fr;gap:14px}
aside,textarea{height:clamp(380px,58vh,800px);overflow:auto;padding:16px;border:1px solid var(--vp-c-divider);border-radius:12px}
h2{font-size:18px;font-weight:600;line-height:1.35}
aside button{display:flex;width:100%;justify-content:space-between;font-size:14px;border-bottom:1px solid var(--vp-c-divider);padding:7px 0;overflow-wrap:anywhere}
aside button:hover,aside span{color:var(--vp-c-brand-1)}
textarea{display:block;width:100%;min-width:0;background:var(--vp-c-bg-soft);font:14px/1.6 var(--vp-font-family-mono);white-space:pre}
@media(max-width:740px){.gallery{grid-template-columns:minmax(0,1fr)}aside{height:auto;max-height:166px}textarea{height:380px}}
</style>
