import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {generateExample} from 'api-doc-viewer'
import {columnTokens} from './render-plugin.mjs'
import {profiles} from './reader.mjs'

const here=fileURLToPath(new URL('.',import.meta.url))
const files=process.argv.slice(2).map(p=>resolve(p))
const out=files.length?join(here,'local'):here
const data=profiles(files,generateExample)
const read=file=>readFileSync(join(here,file),'utf8')
const bundle=await build({entryPoints:[join(here,'view.mjs')],plugins:[columnTokens],bundle:true,format:'iife',minify:true,write:false})
const html=`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DBAPI · Schema history</title>
<style>${read('../node_modules/api-doc-viewer/dist/api-doc-viewer.css')}
${read('style.css')}</style></head>
<body><header id="host"><strong id="format">DBAPI</strong>
<select id="provider" aria-label="Database profile"></select>
<span>Schema · <b id="revision"></b></span>
<button id="latest">Latest</button><button id="compare">Compare previous</button>
<button id="review">DB impact</button><button id="snapshot">YAML</button></header>
<div id="error" role="alert"></div><main id="viewer"></main>
<dialog id="details"><header><strong id="heading"></strong><select id="syntax" aria-label="Declaration form" hidden><option value="yaml">Source YAML</option><option value="expandedYaml">Expanded YAML</option></select><button id="download">Download</button><form method="dialog"><button>Close</button></form></header><pre id="body"></pre></dialog>
<script type="application/json" id="events">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>
<script>${bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script></body></html>`
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'index.html'),html)
writeFileSync(join(out,'LICENSES.txt'),['api-doc-viewer','api-smart-diff'].map(p=>read('../node_modules/'+p+'/LICENSE')).join('\n'))
console.log(join(out,'index.html')+' · '+Object.keys(data).length+' profiles')
