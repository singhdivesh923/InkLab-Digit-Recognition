# InkLab — Handwritten Digit Recognition

Draw one digit on a touch screen or with a mouse. A neural network trained in Python ranks the digits 0–9 and shows the normalized 8 × 8 input, the three highest scores and the full distribution. The app includes drawing tools, local history, a dark theme and a model evaluation page.

## Quick start

Extract the whole project folder and open **index.html** in a current browser. All scripts, fonts and model weights are included. The app can run offline. It needs no accounts, API keys or model downloads.

To use the Python launcher, open a terminal in that folder and run the following.

```sh
python app.py
```

The launcher uses Python's standard library to serve the project on the loopback interface. Open http://127.0.0.1:8000/ if the browser does not open automatically. Close it with Ctrl+C. Use `python app.py --port 8080` to choose another port. Keep the whole project together. The four academic submission files alone do not include the browser interface.

## Train and verify

The recorded environment uses Python 3.12.16 with the exact library versions in requirements.txt. The pretrained model works without installing those packages. From the extracted project folder, run the following commands to evaluate it and optionally retrain it.

```sh
python -m pip install -r requirements.txt
python app.py --test
python app.py --train
python app.py --test
```

On Windows, use `py -3.12` in place of `python` if you have several Python versions. The training command replaces model.js with the new weights and metrics. Reload the page after retraining. Results may vary slightly with platform and dependency versions.

## Project files

| File | Purpose |
| --- | --- |
| [app.py](app.py) | Python training, evaluation, numerical inference, model export and local server |
| [digits.csv](digits.csv) | All 1,797 original labeled images used for the split |
| [requirements.txt](requirements.txt) | Training and evaluation dependencies |
| [InkLab-Project-Report.pdf](InkLab-Project-Report.pdf) | Overview, screenshots of live output, evaluation and limitations |
| index.html, style.css, assets/ | Web interface, fonts, license and illustrations |
| recognizer.js | Crop, center, sample and normalize ink, then run the network |
| model.js | Numeric weights, biases, training information and test metrics |
| samples.js, ui.js | Editable example strokes, pointer controls, results and local history |
| verify.py | Optional cross-check of Python versus JavaScript on the test set. Requires Node.js |

## How the model works

1. Read the CSV columns pixel_0 to pixel_63 in row-major order and the target column label. Divide pixel intensities by 16 to map them to [0, 1].
2. Use an 80/20 stratified split with seed 42. Hold out 360 images. Make four extra versions of each of the 1,437 training examples with shifts, shears, rescaling and intensity variation. This produces 7,185 training images.
3. Fit a scikit-learn MLPClassifier with two ReLU hidden layers of 96 and 48 units. Adam updates the weights. The included model trained for 97 epochs.
4. Export weights and biases to model.js. The browser uses alpha coverage in 64 cells to represent a new drawing and applies the same matrix operations as Python. Examples are stroke paths processed by the same recognizer. Their labels are never passed to the model.
5. Subtract the largest logit for numerical stability, divide by a fixed temperature of 1.8 and apply softmax. The temperature smooths scores without changing their rank. The class with the highest score is the prediction.

## Results and limits

| Evaluation | Result |
| --- | --- |
| Correct test predictions | 354 / 360 |
| Accuracy | 98.33% |
| Macro F1 | 0.9833 |
| Python and JavaScript agreement | 360 / 360 winning labels |

The metrics describe a held-out subset of the supplied data. Writers can appear on both sides of the split. Real touch or mouse handwriting can look different. Confidence concerns an individual drawing and is not a calibrated guarantee. A partial stroke, a letter or several digits can still produce a high score because the model has only ten output classes. History retains at most 24 predictions in local browser storage. Use **History → Clear history** to remove saved results.

## Demonstration

- Choose an example, then draw a 7. Your first pen stroke replaces the example. Add or remove its crossbar to compare scores. Use Clear to begin a new digit.
- Tap Model input to inspect the 64 cells. Select View all to compare the ten scores.
- Reopen a result from History. Select Model insights to inspect the training split and the confusion matrix. A row is a true label and a column is a prediction.
- Keyboard controls include P for pen, E for eraser, C for clear, Ctrl+Z for undo, Ctrl+Shift+Z for redo and 0–9 for examples.

## Data and attribution

E. Alpaydin and C. Kaynak (1998). [Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49). UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The supplied CSV reformats the 1,797-image subset distributed with [scikit-learn load_digits](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html), with named pixel columns and the original class labels. This project makes its own train/test split within that subset. Augmented versions exist only during training. DM Sans font files are included under the SIL Open Font License in [assets/OFL.txt](assets/OFL.txt).
