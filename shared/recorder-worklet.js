/* shared/recorder-worklet.js: hands the sound of a recording to the recorder's worker
 * (shared/recorder.js). It runs on the audio thread and does as little as it can: it
 * copies the samples and sends them every 2048, straight to the worker, so the page's
 * own thread never sees them. Each piece says when it sounded (the AudioContext's
 * own clock, in samples): the picture is timed by the same clock.
 */
const PIECE = 2048;

registerProcessor('recorder-tap', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.to = null;
    this.on = true;
    this.fresh();
    this.port.onmessage = ({ data }) => {
      if (data.to) this.to = data.to;
      else { this.send(); this.to?.postMessage({ end: true }); this.on = false; }
    };
  }
  fresh() { this.left = new Float32Array(PIECE); this.right = new Float32Array(PIECE); this.n = 0; }
  send() {
    if (!this.n || !this.to) return;
    const { left, right, n } = this;
    this.to.postMessage({ left, right, n, at: this.at }, [left.buffer, right.buffer]);
    this.fresh();
  }
  process([input]) {
    if (!this.on) return false;
    if (!this.to) return true;
    if (!this.n) this.at = currentFrame;
    // Nothing connected yet, or a silent stretch: silence is recorded, so time goes on.
    if (input.length) { this.left.set(input[0], this.n); this.right.set(input[1] || input[0], this.n); }
    this.n += 128;
    if (this.n >= PIECE) this.send();
    return true;
  }
});
