/* Shared by the drawing pad and the independent Node verification script. */
(function (scope) {
  'use strict';
  function predict(model, input) {
    if (input.length !== 64 || input.some(x => !Number.isFinite(x) || x < 0 || x > 1)) {
      throw new Error('Expected 64 normalized pixels.');
    }
    let a = input;
    model.layers.forEach(({ w, b }, i) => {
      const next = b.slice();
      for (let j = 0; j < a.length; ++j) {
        for (let k = 0; k < next.length; ++k) next[k] += a[j] * w[j][k];
      }
      a = i === model.layers.length - 1 ? next : next.map(n => Math.max(n, 0));
    });
    const max = Math.max(...a);
    const exps = a.map(n => Math.exp((n - max) / model.temperature));
    const sum = exps.reduce((a, b) => a + b, 0);
    return exps.map((n, digit) => ({ digit, score: n / sum })).sort((a,b) => b.score - a.score);
  }

  /* Convert a transparent bitmap to the same 8 x 8 grid used for training.
     Center the bounding box, scale long strokes and keep narrow ones narrow.
     Alpha coverage, not RGB, measures the ink. Reject stray taps. */
  function pixels(rgba, w, h) {
    let l=w, r=-1, t=h, b=-1;
    for (let y=0; y<h; ++y) {
      for (let x=0; x<w; ++x) {
        if (rgba[(y*w+x)*4+3] > 40) {
          l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
        }
      }
    }
    const width=r-l+1, height=b-t+1;
    if (height < h*.135 || width < 1) return null;
    const sx = Math.min(5.55/width, 8.0/height), sy = 8.0/height;
    const dx = (8 - width*sx)/2;
    const out = Array(64).fill(0);
    for (let y=t; y<=b; ++y) {
      const row=Math.min(7,Math.floor((y-t+.5)*sy));
      for (let x=l; x<=r; ++x) {
        const col = Math.floor((x-l+.5)*sx + dx);
        out[row*8+col] += rgba[(y*w+x)*4+3]/255*sx*sy;
      }
    }
    // Small variations in pen width should not make the input nearly blank.
    const gain = Math.max(1, Math.min(2.1, 17 / out.reduce((a,b) => a+b, 0)));
    return out.map(x => Math.min(1, x * gain));
  }

  scope.Ink = { predict, pixels };
})(typeof window !== 'undefined' ? window : globalThis);
