// The earlier resources dialect also used version 0.4.0. Keep it isolated.
import {readFileSync} from 'node:fs'
import {parse} from 'yaml'
import {project} from './adapter.mjs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
function snapshot(file,label,family){
  const yaml=read(file),raw=parse(yaml)
  const projection=project(raw)
  const entry=Object.keys(raw.resources).find(k=>raw.resources[k].kind!=='extension')??Object.keys(projection.$defs)[0]
  return {legacy:true,entry,doc:{version:raw.version,raw,projection},yaml,source:file,comment:raw.title,author:'DBAPI',family:'Legacy · '+family,label:label+' · legacy'}
}
export function legacyGallery(){
  const groups={}
  let family
  for(const line of read('catalog.txt').trim().split('\n')){
    if(line.startsWith('# ')){family=line.slice(2);continue}
    const [label,id]=line.split('|')
    groups['legacy-'+id]=['','v2/'].map(prefix=>snapshot('examples/'+prefix+id+'.yaml',label,family))
  }
  groups['legacy-components']=[snapshot('components.yaml','Components','Contracts')]
  return groups
}
