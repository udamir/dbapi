const { PGlite } = require('@electric-sql/pglite')

module.exports = async function catalog(sql) {
  const db = new PGlite()
  const rows = async text => (await db.query(text)).rows
  try {
    await db.exec(sql)
    return await require('../../tools/pg-catalog.cjs')(rows)
  } finally { await db.close() }
}
