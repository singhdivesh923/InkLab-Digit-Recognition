"""InkLab: train a neural network, export its weights, or run the drawing app.

Usage from the project folder:
  python app.py --train       Train from digits.csv and export model.js
  python app.py --test        Evaluate the shipped weights on the held-out rows
  python app.py               Open the local drawing app, no internet required
"""
from __future__ import annotations

import argparse
import functools
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

ROOT = Path(__file__).resolve().parent
CSV = ROOT / "digits.csv"
WEIGHTS = ROOT / "model.js"
PREFIX = "window.INKLAB_MODEL = "
SEED = 42
# A fixed temperature smooths overconfident scores for drawings. It does not
# change the winning class or turn a softmax score into a calibrated probability.
TEMPERATURE = 1.8


def split_data():
    """Keep test images separate before making any augmented training data."""
    import numpy as np
    from sklearn.model_selection import train_test_split

    table = np.loadtxt(CSV, delimiter=",", skiprows=1)
    if table.shape != (1797, 65) or not np.isfinite(table).all():
        raise ValueError("Expected 1,797 rows with 64 pixels and a class label.")
    pixels, labels = table[:, :-1], table[:, -1].astype(int)
    if pixels.min() < 0 or pixels.max() > 16 or set(labels) != set(range(10)):
        raise ValueError("Check pixel values (0 to 16) and labels (0 to 9).")
    return train_test_split(pixels / 16.0, labels, stratify=labels,
                            test_size=0.20, random_state=SEED)


def augment(x, y):
    """Make four additional variants per training image, never per test image."""
    import numpy as np
    from scipy.ndimage import affine_transform

    rng = np.random.default_rng(SEED)
    images = [x]
    for _ in range(4):
        batch = []
        for row in x:
            # The matrix maps output coordinates back into the 8 x 8 source.
            transform = np.array([[rng.uniform(.94, 1.07), rng.uniform(-.08, .08)],
                                  [rng.uniform(-.15, .15), rng.uniform(.86, 1.16)]])
            center = np.array([3.5, 3.5])
            offset = center - transform @ center + rng.uniform(-.38, .38, 2)
            warped = affine_transform(row.reshape(8, 8), transform, offset,
                                      order=1, mode="grid-constant")
            varied = warped ** rng.uniform(.7, 1.4) * rng.uniform(.9, 1.35)
            batch.append(np.clip(varied, 0, 1).ravel())
        images.append(np.array(batch))
    return np.vstack(images), np.tile(y, len(images))


def scores(model, x):
    """Forward pass matching the operations in recognizer.js."""
    import numpy as np

    a = np.asarray(x, dtype=float)
    for i, layer in enumerate(model["layers"]):
        a = a @ np.asarray(layer["w"]) + np.asarray(layer["b"])
        if i < len(model["layers"]) - 1:
            a = np.maximum(a, 0.0)
    a = (a - a.max(axis=-1, keepdims=True)) / model["temperature"]
    p = np.exp(a)
    return p / p.sum(axis=-1, keepdims=True)


def evaluate(model, x_test, y_test):
    import numpy as np
    from sklearn.metrics import confusion_matrix, f1_score

    probabilities = scores(model, x_test)
    np.testing.assert_allclose(probabilities.sum(axis=1), 1.0, atol=1e-10)
    predicted = probabilities.argmax(axis=1)
    correct = int(np.count_nonzero(predicted == y_test))
    metrics = dict(correct=correct, test=len(y_test),
                   accuracy=correct / len(y_test),
                   macroF1=float(f1_score(y_test, predicted, average="macro")),
                   confusion=confusion_matrix(y_test, predicted).tolist())
    print(f"Test: {correct}/{len(y_test)} correct, accuracy {metrics['accuracy']:.2%}, "
          f"macro F1 {metrics['macroF1']:.4f}")
    print("Confusion matrix (true labels down, predictions across)")
    print(np.asarray(metrics["confusion"]))
    return metrics


def train():
    """Fit a two-hidden-layer network and save numeric arrays, no pickle needed."""
    import numpy as np
    import sklearn
    from sklearn.neural_network import MLPClassifier
    from threadpoolctl import threadpool_limits

    x_train, x_test, y_train, y_test = split_data()
    x_aug, y_aug = augment(x_train, y_train)
    net = MLPClassifier(hidden_layer_sizes=(96, 48), activation="relu",
                        solver="adam", batch_size=128, learning_rate_init=.002,
                        random_state=SEED, max_iter=160, tol=.0001, n_iter_no_change=10)
    with threadpool_limits(limits=1):
        net.fit(x_aug, y_aug)
    model = dict(train=len(y_train), augmented=len(y_aug), epochs=net.n_iter_,
                 version=sklearn.__version__, temperature=TEMPERATURE,
                 layers=[dict(w=w.round(9).tolist(), b=b.round(9).tolist())
                         for w, b in zip(net.coefs_, net.intercepts_)])
    model.update(evaluate(model, x_test, y_test))
    # Export should preserve all the predictions of the Python classifier.
    np.testing.assert_array_equal(scores(model, x_test).argmax(1), net.predict(x_test))
    WEIGHTS.write_text(PREFIX + json.dumps(model, separators=(",", ":")) + ";\n",
                       encoding="utf-8")
    print(f"Exported {WEIGHTS.name}. Original train rows: {len(x_train)}. "
          f"After augmentation: {len(y_aug)}. Epochs: {net.n_iter_}.")


def test():
    _, x_test, _, y_test = split_data()
    content = WEIGHTS.read_text(encoding="utf-8").strip()
    if not content.startswith(PREFIX):
        raise ValueError("model.js is missing its model declaration.")
    model = json.loads(content[len(PREFIX):].removesuffix(";"))
    metrics = evaluate(model, x_test, y_test)
    if metrics["confusion"] != model["confusion"] or metrics["correct"] != model["correct"]:
        raise ValueError("The exported model and stored test results do not match.")
    print("PASS: exported network and stored confusion matrix agree.")


def serve(port, open_browser):
    if not WEIGHTS.is_file():
        train()
    handler = functools.partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"InkLab is running at {url}  (Ctrl+C to stop)", flush=True)
        if open_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--train", action="store_true", help="Train, verify and export the network.")
    action.add_argument("--test", action="store_true", help="Verify the included model.")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if args.train:
        train()
    elif args.test:
        test()
    else:
        serve(args.port, not args.no_browser)
