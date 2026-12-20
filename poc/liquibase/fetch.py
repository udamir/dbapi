"""Install only the locked Maven artifacts into a local jar directory."""
from pathlib import Path
import hashlib
import sys
import urllib.request

dest = Path(sys.argv[1])
dest.mkdir(parents=True, exist_ok=True)
for line in Path(__file__).with_name('jars.lock').read_text().splitlines():
    digest, path = line.split()
    target = dest / Path(path).name
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == digest:
        continue
    with urllib.request.urlopen('https://repo.maven.apache.org/maven2/'+path, timeout=90) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('Checksum mismatch for '+path)
    target.write_bytes(data)
