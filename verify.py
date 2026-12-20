"""Optional test: compare the browser's network with Python for all test rows."""
import json
import shutil
import subprocess

import numpy as np

import app

if not shutil.which("node"):
    raise SystemExit("Install Node.js for this optional check, or run python app.py --test.")

_, x_test, _, y_test = app.split_data()
model = json.loads(app.WEIGHTS.read_text(encoding="utf-8").strip()[len(app.PREFIX):-1])
expected = app.scores(model, x_test)
javascript = """
global.window = global;
require('./model.js');
require('./recognizer.js');
const rows = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const scores = rows.map(row => Ink.predict(INKLAB_MODEL, row)
    .sort((a, b) => a.digit - b.digit).map(item => item.score));
process.stdout.write(JSON.stringify(scores));
"""
raw = subprocess.check_output(["node", "-e", javascript], cwd=app.ROOT,
                              input=json.dumps(x_test.tolist()).encode())
actual = np.array(json.loads(raw))
np.testing.assert_allclose(actual, expected, rtol=1e-10, atol=1e-10)
np.testing.assert_array_equal(actual.argmax(axis=1), expected.argmax(axis=1))
print(f"PASS: Python and JavaScript agree on {len(y_test)} test predictions.")
print(f"Correctly labeled test images: {(actual.argmax(axis=1)==y_test).sum()}")
