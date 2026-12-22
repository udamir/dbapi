const fs=require('node:fs'),path=require('node:path')
const {marked}=require('marked')
let n=0,links=''
const body=marked.parse(fs.readFileSync(path.join(__dirname,'README.md'),'utf8'))
.replace(/<h2>(.*?)<\/h2>/g,(_,name)=>{
 const id='section-'+(++n)
 links+='<a href="#'+id+'">'+name+'</a>'
 return '<h2 id="'+id+'">'+name+'</h2>'
})
.replaceAll('<table>','<div class="scroll"><table>').replaceAll('</table>','</table></div>')
fs.writeFileSync(path.join(__dirname,'report.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DBAPI 0.1 · Compact declarations and native syntax</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#163244;background:#f4f7f9;font:16px/1.65 system-ui}main{display:grid;grid-template-columns:235px minmax(0,1fr);max-width:1390px;margin:auto}article{padding:24px 5% 90px;background:white}aside{padding:40px 20px;align-self:start;position:sticky;top:0;font:600 14px/1.5 system-ui;color:#487486}aside a{display:block;margin:20px 0;text-decoration:none}a{color:#006e72}a:focus-visible{outline:3px solid #e8ad41;outline-offset:3px}aside a:hover{text-decoration:underline}h1,h2,h3{line-height:1.23;letter-spacing:-.02em}h1{font-size:clamp(28px,4vw,47px)}h2{font-size:29px;padding-top:24px;border-top:2px solid #d6e5ea;margin-top:54px}h3{margin-top:36px;font-size:21px}.scroll{overflow:auto}table{border-collapse:collapse;font-size:14px;line-height:1.5;width:100%;min-width:660px}td,th{padding:12px;vertical-align:top;text-align:left;border-bottom:1px solid #d9e3ea}th{background:#17384b;color:white}td:first-child{font-weight:600;min-width:138px}tr:nth-child(even){background:#f4f8fa}code{font:0.91em/1.55 ui-monospace,monospace;overflow-wrap:anywhere;color:#006062;background:#eaf5f3;border-radius:4px;padding:.1em .2em}pre{padding:18px;border-radius:8px;overflow:auto;background:#102e41}pre code{color:#e0f6fa;background:none}li{margin:9px 0}@media(max-width:850px){main{display:block}aside{position:static;padding:18px}aside a{display:inline-block;margin:4px 12px 0 0}article{padding-top:6px}}
</style><main><aside aria-label="Report sections">DBAPI 0.1 · AUTHORING${links}</aside><article>${body}</article></main></html>`)
