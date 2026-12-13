from pathlib import Path
import re,hashlib
matrix=Path("docs/TRACEABILITY.md").read_text()
rows=[r.split(" | ") for r in matrix.splitlines() if r.startswith("| F-")]
assert len(rows)==128
ids=[r[0][2:] for r in rows]
assert ids==[f"F-{n:03}" for n in range(1,141) if n not in (9,51,52,53,59,72,74,75,76,80,121,122)]
assert all(len(row)==7 and row[4] in ("open","partial","built") for row in rows)
tests="\n".join(f.read_text() for f in Path("backend/jobs").glob("test*.py"))
for row in rows:
 if row[5]!="—":
  for label in row[5].split(", "):
   assert f"def test_{label}(" in tests,label
print({state:sum(row[4]==state for row in rows) for state in ("built","partial","open")})
