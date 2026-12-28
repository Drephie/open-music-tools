/* shared/mp4.js: writes an MP4 file (H.264 picture, AAC sound) from pieces that are
 * already encoded. Pure code: no DOM, no encoder. Used by shared/recorder-worker.js.
 *
 *   const file = createMp4({ width, height, rate, channels })
 *   file.picture(size, time, key)   one encoded picture was added to the data: its
 *                 bytes, when it is shown (seconds) and whether it is a key picture
 *   file.sound(size)                one AAC packet (1024 samples) was added
 *   file.head({ avcC, aac, skip, samples, colours }) -> [Uint8Array, …]  the front of the
 *                 file; the data follows it, in the order it was added.
 *                 avcC, aac: the encoders' own descriptions
 *                 skip: samples the AAC encoder puts before the real sound
 *                 samples: the length of the real sound
 *                 colours: the encoder's colorSpace, or null
 *
 * It is a plain file: everything a player needs stands at the front, no fragments.
 * QuickTime, phones, TikTok, Instagram and video editors open it. Only the sizes and
 * times are kept here (a few bytes per picture); the data stays with the caller.
 * Tests: tests/recorder.html (tests/tools/recorder-test.py page runs it).
 */

const TICKS = 90000;       // the picture's clock, per second
const PACKET = 1024;       // samples in an AAC packet

const COLOUR = [{ bt709: 1, bt470bg: 5, smpte170m: 6 }, { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, { bt709: 1, bt470bg: 5, smpte170m: 6 }];

const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u16 = (...v) => Uint8Array.from(v.flatMap((n) => [n >> 8 & 255, n & 255]));
function u32(...v) {
  const out = new Uint8Array(v.length * 4), view = new DataView(out.buffer);
  v.forEach((n, i) => view.setUint32(i * 4, n));
  return out;
}
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const box = (name, ...parts) => { const body = join(parts); return join([u32(body.length + 8), text(name), body]); };
const full = (name, version, flags, ...parts) => box(name, u32((version << 24 | flags) >>> 0), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/* Runs of the same number, as [how many, the number]: how MP4 writes long lists. */
function runs(list) {
  const out = [];
  for (const v of list) {
    if (out.length && out[out.length - 1] === v) out[out.length - 2]++;
    else out.push(1, v);
  }
  return out;
}
const table = (name, version, list, perRow) => full(name, version, 0, u32(list.length / perRow), numbers(list));
function numbers(list) {   // also negative ones, and lists too long for u32(...)
  const out = new Uint8Array(list.length * 4), view = new DataView(out.buffer);
  for (let i = 0; i < list.length; i++) view.setInt32(i * 4, list[i] | 0);
  return out;
}

/* The AAC encoder's own description: Safari wraps it in the boxes this file writes itself. */
function plainAac(d) {
  let at = 0;
  const length = () => { let n = 0, b; do { b = d[at++]; n = n * 128 + (b & 127); } while (b & 128); return n; };
  if (d[0] !== 3) return d;
  while (at < d.length) {
    const tag = d[at++], n = length();
    if (tag === 5) return d.slice(at, at + n);
    at += tag === 3 ? 3 : tag === 4 ? 13 : n;
  }
  return d;
}

export function createMp4({ width, height, rate, channels }) {
  const pictures = { sizes: [], times: [], keys: [] }, sounds = { sizes: [] };
  const groups = { p: [], s: [] };   // chunks: [where it starts in the data, how many pieces]
  let size = 0, last = '';

  function add(track, kind, bytes) {
    track.sizes.push(bytes);
    if (kind === last) groups[kind][groups[kind].length - 1][1]++;
    else groups[kind].push([size, 1]);
    last = kind;
    size += bytes;
  }

  function samplesTable(track, chunks, base, long, entry, times, more = []) {
    const first = [];
    chunks.forEach(([, n], i) => { if (!i || chunks[i - 1][1] !== n) first.push(i + 1, n, 1); });
    const offsets = long
      ? full('co64', 0, 0, u32(chunks.length), numbers(chunks.flatMap(([at]) => [Math.floor((base + at) / 2 ** 32), (base + at) >>> 0])))
      : table('stco', 0, chunks.map(([at]) => base + at), 1);
    return box('stbl', full('stsd', 0, 0, u32(1), entry), ...times, table('stsc', 0, first, 3),
      full('stsz', 0, 0, u32(0, track.sizes.length), numbers(track.sizes)), offsets, ...more);
  }
  function track(id, seconds, edit, isSound, scale, length, tables) {
    const tkhd = full('tkhd', 0, 3, u32(0, 0, id, 0, Math.round(seconds * 1000), 0, 0), u16(0, 0, isSound ? 0x100 : 0, 0), MATRIX, u32(isSound ? 0 : width * 65536, isSound ? 0 : height * 65536));
    const elst = full('elst', 0, 0, u32(1, Math.round(seconds * 1000)), u32(edit), u16(1, 0));
    const mdhd = full('mdhd', 0, 0, u32(0, 0, scale, length), u16(0x55c4, 0));
    const hdlr = full('hdlr', 0, 0, u32(0), text(isSound ? 'soun' : 'vide'), u32(0, 0, 0), text(isSound ? 'Sound\0' : 'Video\0'));
    const minf = box('minf', isSound ? full('smhd', 0, 0, u16(0, 0)) : full('vmhd', 0, 1, u16(0, 0, 0, 0)),
      box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), tables);
    return box('trak', tkhd, box('edts', elst), box('mdia', mdhd, hdlr, minf));
  }

  function moov(base, long, { avcC, aac, skip, samples, colours }) {
    const tracks = [], seconds = samples / rate;
    if (pictures.sizes.length) {
      // An encoder may send pictures in another order than they are shown: the file
      // keeps the order they came in, and says how far each is from its turn.
      // The first one is shown from the very start, so the picture isn't moved against the sound.
      const start = Math.min(...pictures.times.slice(0, 32)), shown = pictures.times.map((t) => (t === start ? 0 : Math.round(t * TICKS))), turns = [...shown].sort((a, b) => a - b);
      const end = Math.max(Math.round(seconds * TICKS), turns[turns.length - 1] + TICKS / 60);
      const lengths = turns.map((t, i) => (i + 1 < turns.length ? turns[i + 1] : end) - t);
      const times = [table('stts', 0, runs(lengths), 2)];
      const away = shown.map((t, i) => t - turns[i]);
      if (away.some(Boolean)) times.push(table('ctts', 1, runs(away), 2));
      times.push(table('stss', 0, pictures.keys, 1));
      const known = colours && COLOUR.map((codes, i) => codes[[colours.primaries, colours.transfer, colours.matrix][i]]);
      const colour = known?.every(Boolean) ? box('colr', text('nclx'), u16(...known), Uint8Array.of(colours.fullRange ? 128 : 0)) : [];
      const entry = box('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', avcC), colour);
      tracks.push(track(1, end / TICKS, 0, false, TICKS, end, samplesTable(pictures, groups.p, base, long, entry, times)));
    }
    const tag = (n, ...parts) => { const body = join(parts); return join([Uint8Array.of(n, 0x80, 0x80, 0x80, body.length), body]); };
    const esds = full('esds', 0, 0, tag(3, u16(0), Uint8Array.of(0), tag(4, Uint8Array.of(0x40, 0x15, 0, 0, 0), u32(256000, 192000), tag(5, plainAac(aac))), tag(6, Uint8Array.of(2))));
    const mp4a = box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(channels, 16), u32(0), u32(rate * 65536), esds);
    const n = sounds.sizes.length;
    // "Each packet needs the one before it" ('roll', −1): without it Apple's players take
    // away 2112 samples of their own accord, besides the ones `skip` says, and the sound is 44 ms early.
    const roll = [full('sgpd', 1, 0, text('roll'), u32(2, 1), u16(0xffff)), full('sbgp', 0, 0, text('roll'), u32(1, n, 1))];
    tracks.push(track(2, seconds, skip, true, rate, n * PACKET, samplesTable(sounds, groups.s, base, long, mp4a, [table('stts', 0, [n, PACKET], 2)], roll)));
    const mvhd = full('mvhd', 0, 0, u32(0, 0, 1000, Math.round(seconds * 1000), 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(3));
    return box('moov', mvhd, ...tracks);
  }

  return {
    picture(bytes, time, key) {
      add(pictures, 'p', bytes);
      pictures.times.push(time);
      if (key) pictures.keys.push(pictures.sizes.length);
    },
    sound(bytes) { add(sounds, 's', bytes); },
    get size() { return size; },
    head(about) {
      const ftyp = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
      const long = size > 4e9;
      const mdat = long ? join([u32(1), text('mdat'), u32(Math.floor((size + 16) / 2 ** 32), (size + 16) >>> 0)]) : join([u32(size + 8), text('mdat')]);
      const length = moov(0, long, about).length;   // the offsets don't change its size
      return [ftyp, moov(ftyp.length + length + mdat.length, long, about), mdat];
    },
  };
}
