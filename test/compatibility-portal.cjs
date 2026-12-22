const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require('playwright')
const { parse } = require('yaml')
const profiles = require('../docs/compatibility/profiles.json')
const paths = require('../docs/compatibility/paths.json')
const findings = require('../docs/compatibility/findings.json')
const limits = require('../docs/compatibility/limits.json')
const { assess, aggregate, scopes, grades } = require('../docs/compatibility/model.mjs')
const dir = path.resolve(__dirname, '../docs/.vitepress/dist')

const totals = [
  [[3738, 0, '100.00'], [3738, 30, '99.30'], [3064, 0, '100.00']],
  [[577, 0, '100.00'], [466, 431, '7.73'], [31, 0, '100.00']],
  [[38, 0, '100.00'], [38, 38, '0.00'], [38, 13, '90.65']]
]
assert.equal(new Set(profiles.map(p => p.id)).size, 37)
for (const [i, scope] of scopes.entries()) {
  const all = assess(profiles, paths, scope)
  assert.deepEqual(aggregate(all).map(s => [s.total, s.total - s.passed, (s.fit * 100).toFixed(2)]), totals[i])
  for (const p of all) {
    assert.ok(limits[p.id])
    for (const row of p.rows) {
      assert.ok(row.path)
      assert.ok(row.marks.every(mark => grades[mark]))
      assert.equal(row.marks.includes('F'), Boolean(findings[row.rule]))
    }
  }
}

async function test() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 840 } })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      const file = path.resolve(dir, '.' + url.pathname)
      if (url.origin !== 'https://dbapi.test' || !file.startsWith(dir + path.sep)) return route.abort()
      return route.fulfill({ path: file })
    })
    await page.goto('https://dbapi.test/compatibility.html#redis')
    const ui = page.locator('.compat')
    await ui.getByRole('heading', { name: 'Redis', exact: true }).waitFor()
    const article = ui.locator('article')
    const choose = id => ui.locator('[data-provider="' + id + '"]').click()
    for (const p of profiles) {
      await choose(p.id)
      assert.equal(await article.locator('h2').textContent(), p.name)
      const [query, snippet, example] = await article.locator('pre').allTextContents()
      assert.ok(query && !/undefined|#\/runtime/.test(query), p.id)
      const schema = parse(example)
      assert.equal(schema.database.type, p.id)
      assert.deepEqual(Object.values(parse(snippet).operations)[0], Object.values(schema.operations)[0])
    }
    await choose('postgresql')
    await article.locator('.matrix summary').click()
    await ui.getByLabel('Only gaps').check()
    assert.equal(await ui.locator('tbody tr').count(), 2)
    await ui.getByLabel('Filter by path').fill('foreignKeys')
    assert.equal(await ui.locator('tbody tr').count(), 1)
    await ui.getByLabel('Filter profiles').selectOption('adapter')
    assert.equal(await ui.locator('[data-provider]').count(), 3)
    await ui.getByLabel('Search profiles').fill('mongodb')
    await ui.getByText('Clear filters').click()
    assert.equal(await ui.locator('[data-provider]').count(), 37)
    await page.setViewportSize({ width: 360, height: 760 })
    await ui.getByLabel('Search profiles').fill('MongoDB')
    for (const [index, scope] of scopes.entries()) {
      await ui.getByRole('button', { name: scope, exact: true }).click()
      assert.deepEqual(await ui.locator('.totals strong').allTextContents(), totals[index].map(t => t[2] + '%'))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    }
    assert.deepEqual(errors, [])
    console.log('Compatibility portal verified for 37 profiles, 3 scopes and mobile layout.')
  } finally { await browser.close() }
}
test().catch(error => { console.error(error); process.exitCode = 1 })
