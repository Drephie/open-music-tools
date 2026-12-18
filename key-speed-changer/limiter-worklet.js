/* key-speed-changer/limiter-worklet.js: ./limiter.js as an AudioWorklet node
 * ('ksc-limiter', one input, one stereo output), after the live stretch node. */
import { createLimiter } from './limiter.js';

registerProcessor('ksc-limiter', class extends AudioWorkletProcessor {
  process([input], [output]) {
    if (!this.limiter) this.limiter = createLimiter(output.length, sampleRate);
    output.forEach((o, c) => { const x = input[c] || input[0]; if (x) o.set(x); });
    this.limiter.process(output, output[0].length);
    return true;
  }
});
