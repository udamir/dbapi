const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 const errors=[]
 try{
 const page=await b.newPage({viewport:{width:1481,height:1032},colorScheme:'dark'})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(3500)
 const base=pathToFileURL(__dirname+'/index.html').href
 await page.goto(base)
 assert.equal(await page.locator('#host strong').textContent(),'DBAPI 0.1.0')
 const data=JSON.parse(await page.locator('#events').textContent())
 const legacy=Object.entries(data).filter(([,rows])=>rows[0].legacy)
 async function checkLegacy(){
   const p=await b.newPage({viewport:{width:1481,height:1032}})
   p.setDefaultTimeout(5000)
   p.on('pageerror',e=>errors.push(e.message))
   while(legacy.length){
     const [id,rows]=legacy.shift()
     const {entry,doc}=rows.at(-1)
     await p.goto(base+'?db='+id)
     await p.locator('.lb-rop').filter({hasText:doc.projection.$defs[entry].dbTitle}).first().waitFor()
     assert.equal(await p.locator('#provider').inputValue(),id)
     if(rows.length===2){
       await p.locator('#compare').click()
       await p.waitForURL(/history=/)
       await p.locator('#review').click()
       const review=await p.locator('#body').innerText()
       assert(review.includes('→'),id+' '+review)
     }
     assert.equal(await p.locator('#error').textContent(),'')
   }
   await p.close()
 }
 await Promise.all([checkLegacy(),checkLegacy(),checkLegacy()])
 for(const [id,rows] of Object.entries(data)){
   if(rows[0].legacy)continue
   const defs=rows.at(-1).doc.projection.$defs
   const ids=Object.keys(defs).filter(key=>/^(tables|materializedViews|operations|keyPatterns|collections|enums|extensions)\./.test(key))
   for(const key of ids){
    await page.goto(base+'?db='+id+'#entry='+encodeURIComponent('$defs:'+key))
    const heading=page.locator('.lb-rop').first()
    await heading.filter({hasText:defs[key].dbTitle}).waitFor()
    const content=await page.locator('.lb-pane').first().innerText()
    assert.equal(await page.locator('#error').textContent(),'')
    if(key.startsWith('extensions.'))assert(content.includes(id.endsWith('-writers')?'Language':id==='redis-search'?'FT.CREATE':'CREATE SYNONYM'))
    if(id==='dynamodb-writers'&&key.startsWith('collections.'))assert(content.includes('Document scope')&&content.includes('operation'))
    if(key==='tables.id-sales-orders'){
      assert(content.includes('FK customers.id'))
      assert(content.includes('DESC NULLS LAST'))
      assert(content.includes('buyer.id'))
      assert(content.includes('CASCADE'))
      assert(content.indexOf('customer_fk')>content.indexOf('FK customers.id'))
      assert.equal(content.split('customer_fk').length,2)
      assert(content.includes('numeric('))
      assert(content.includes('order_state'))
      assert(!content.includes('Logical type'))
    }
    if(id==='split-orders'&&key.endsWith('findOrder'))assert(content.includes('string'))
    if(['postgresql','clickhouse','split-orders'].includes(id)){
      console.log(key,content.slice(0,170).replaceAll('\n',' '))
      if(['sales-orders','Events','findOrder'].some(s=>key.endsWith(s)))await page.screenshot({path:__dirname+'/'+id+'.png'})
    }
   }
 }
 for(const id of ['postgresql-flyway','clickhouse-flyway','postgresql-liquibase','clickhouse-liquibase']){
   await page.goto(base+'?db='+id)
   await page.locator('.lb-rop').first().waitFor()
   assert.equal(await page.locator('#coverage').innerText(),id.endsWith('liquibase')?'complete':'partial')
   await page.locator('#coverage').click()
   assert((await page.locator('#body').innerText()).includes('visibility'))
   await page.locator('dialog button').last().click()
   await page.locator('#compare').click()
   await page.waitForTimeout(400)
   await page.locator('#review').click()
   const text=await page.locator('#body').innerText()
   assert(text.includes('→')&&!text.includes('No structural changes'),text)
   await page.locator('dialog button').last().click()
 }
 await page.goto(base+'?db=review#entry=%24defs%3Atables.id-sales-orders')
 await page.locator('#compare').click()
 await page.waitForTimeout(500)
 await page.locator('#review').click()
 const changes=await page.locator('#body').innerText()
 for(const name of ['currency','numeric(16,2)','comment','include'])assert(changes.includes(name),changes)
 await page.locator('dialog button').last().click()
 await page.screenshot({path:__dirname+'/review.png'})
 console.log('Profiles',Object.keys(data).length,errors)
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
