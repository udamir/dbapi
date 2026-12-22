const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage()
 await page.goto(require('node:url').pathToFileURL(path.join(__dirname,'matrix.html')).href)
 const summary=()=>page.locator('#summary').innerText()
 for(const index of [0,1,2]){
 await page.selectOption('#stage',{index})
 console.log(await summary())
 assert.equal(await page.locator('tbody tr').count(),461)
 }
 await page.selectOption('#stage',{index:0})
 await page.selectOption('#root','tables')
 await page.fill('#q','prefix length')
 assert.match(await summary(),/^1 row .*2 applicable/)
 await page.selectOption('#profile','ClickHouse')
 assert.match(await summary(),/^0 rows/)
 await page.click('#reset')
 assert.equal(await page.locator('tbody tr').count(),461)
 await page.getByText('Design notes').click()
 assert.equal(await page.locator('pre').count(),21)
 assert.equal(await page.locator('aside a').count(),6)
 } finally {await browser.close()}
})()
