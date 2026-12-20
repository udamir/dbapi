"""Replay trusted SQL in a fresh local chDB session and export catalog facts."""
import json
import sys
import tempfile
from chdb import session

with tempfile.TemporaryDirectory() as path:
    db = session.Session(path)
    def rows(sql):
        return json.loads(str(db.query(sql, "JSON")))["data"]
    try:
        db.query(sys.stdin.read())
        print(json.dumps(dict(
            version=rows("SELECT version() AS v")[0]["v"],
            objects=rows("""SELECT name, engine, engine_full, sorting_key, primary_key,
              partition_key, create_table_query, as_select FROM system.tables
              WHERE database='sales' ORDER BY name"""),
            columns=rows("""SELECT table AS owner, name,type,default_kind,default_expression,
              compression_codec FROM system.columns WHERE database='sales' ORDER BY table,position"""),
            indexes=rows("""SELECT table AS owner,name,expr,type_full,granularity
              FROM system.data_skipping_indices WHERE database='sales' ORDER BY table,name""")
        )))
    finally:
        db.close()
