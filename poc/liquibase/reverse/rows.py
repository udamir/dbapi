"""One row before view creation and another afterwards, in a disposable database."""
import json
import sys
import tempfile
from chdb import session

base, upgrade = json.load(sys.stdin)
with tempfile.TemporaryDirectory() as path:
    db = session.Session(path)
    try:
        def rows(query):
            return json.loads(str(db.query(query, "JSON")))["data"]
        db.query(base)
        db.query("""INSERT INTO sales.orders (id,created,customer_id,state,total,memo,obsolete)
                  VALUES (1,now(),7,'paid',10,'before',42)""")
        before = rows("SELECT memo,obsolete FROM sales.orders")[0]
        db.query(upgrade)
        db.query("""INSERT INTO sales.orders (id,created,customer_id,state,total,note)
                  VALUES (2,now(),7,'paid',20,'after')""")
        # Controlled experiment only. We know the sole historical ID and run once.
        before_fix = int(rows("SELECT sum(amount) AS n FROM sales.totals")[0]["n"])
        db.query("""INSERT INTO sales.totals (customer_id,amount)
                  SELECT customer_id,sum(total) FROM sales.orders WHERE id=1 GROUP BY customer_id""")
        print(json.dumps(dict(
            before=before,
            oldRow=rows("SELECT note,payload FROM sales.orders WHERE id=1")[0],
            paidCount=int(rows("SELECT count() AS n FROM sales.paid")[0]["n"]),
            sourceSum=int(rows("SELECT sum(total) AS n FROM sales.orders")[0]["n"]),
            viewSum=before_fix,
            afterFixtureBackfill=int(rows("SELECT sum(amount) AS n FROM sales.totals")[0]["n"])
        )))
    finally:
        db.close()
