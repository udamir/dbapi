// Print the composed document with canonical constraint pointers for other tools.
const {load}=require('./references.cjs')
const YAML=require('yaml')
const file=process.argv[2]
if(!file)throw Error('Usage: node tools/expand.cjs path/to/document.yaml')
const {document}=load(file)
if(!['0.4.0','0.5.0'].includes(document.dbapi))throw Error('Expected DBAPI 0.4.0 or 0.5.0')
process.stdout.write(YAML.stringify(document,{lineWidth:110,aliasDuplicateObjects:false}))
