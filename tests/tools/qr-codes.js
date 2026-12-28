/* Prints QR codes for qr-check.swift: a line with the text, then its rows (0, 1). */
import { qrMatrix } from '../../shared/qr.js';
import { pack, readProgress } from '../../shared/progress.js';
const texts = [`https://openmusictools.org/music-theory/#progress=${pack(readProgress(() => ({})))}`, 'ñ è ♭ ♯ 🎵'];
for (let n = 1; n <= 997; n += n < 60 ? 9 : 23) texts.push(Array.from({ length: n }, (_, i) => 'abcXYZ019-_./#='[(i * 7 + n) % 15]).join(''));
texts.push('q'.repeat(997));
texts.forEach((t) => print(`${t}\n${qrMatrix(t).map((r) => r.map((d) => (d ? 1 : 0)).join('')).join(' ')}`));
