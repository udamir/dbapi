"""Probe the bundled migrations only. All writes are local and disposable."""
import tempfile
from pathlib import Path
from chdb import session

with tempfile.TemporaryDirectory() as path:
    db = session.Session(path)
    try:
        db.query(Path("generated/clickhouse.sql").read_text())
        insert = "INSERT INTO sales.orders (id,created,customer_id,total) VALUES "
        db.query(insert + "(1,now(),7,10),(1,now(),7,10)")
        def scalar(sql):
            return str(db.query(sql, "CSV")).strip()
        assert scalar("SELECT count() FROM sales.orders") == "2"
        assert scalar("SELECT count() FROM sales.orders WHERE isNull(note) AND state='draft' AND tax=2") == "2"
        assert scalar("SELECT toInt64(sum(amount)) FROM sales.totals") == "20"
        try:
            db.query(insert + "(2,now(),7,-1)")
        except Exception as error:
            assert "positive" in str(error), error
        else:
            raise AssertionError("Expected CHECK violation")
        print("ClickHouse duplicate layout key, defaults, generated values, CHECK and MV passed")
    finally:
        db.close()
