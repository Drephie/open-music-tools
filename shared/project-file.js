/* shared/project-file.js: a song project as one file (.omt, "Open Music Tools"):
 * the song's own sound file and what a tool knows about it, to open again later
 * or on another device. Made and read on the device. Pure but for Blob.
 * Tested by tests/chord-finder.html (and, without Blobs, jsc).
 *
 *   packProject({ kind, data }, audioBytes | null, voiceBytes | null) -> [parts for new Blob(...)]
 *     kind: the tool ('chord-finder'); data: anything JSON can hold
 *   projectBlob({ kind, data }, audio: Blob | null, voice: Blob | null) -> Blob
 *     voice: the song's separated voice (./voice-file.js), when there is one
 *   isProject(bytes) -> do the first bytes say so?
 *   readProject(ArrayBuffer) -> { kind, data, audio: ArrayBuffer,
 *     voice: ArrayBuffer | null }  or null when it isn't one or is broken. data came from a file, maybe somebody else's:
 *     check every value before using it.
 *
 * The file: "OMTSONG1", the length of the JSON (4 bytes, the smallest first),
 * the JSON (UTF-8: { kind, data }), then the sound file as it was. With a voice:
 * "OMTSONG2", the JSON also says how many bytes the sound file has (audioBytes),
 * and the voice's file follows it. The Jam
 * Machine's .omt files are plain JSON, so one is never taken for the other.
 */
const MARK = 'OMTSONG', MAX_JSON = 20e6;

const sizeOf = (x) => x.size ?? x.byteLength;

export function packProject({ kind, data }, audio, voice = null) {
  const two = !!(audio && voice), json = new TextEncoder().encode(JSON.stringify({ kind, data, ...(two ? { audioBytes: sizeOf(audio) } : {}) })), mark = MARK + (two ? 2 : 1), head = new Uint8Array(12);
  for (let i = 0; i < 8; i++) head[i] = mark.charCodeAt(i);
  new DataView(head.buffer).setUint32(8, json.length, true);
  return two ? [head, json, audio, voice] : audio ? [head, json, audio] : [head, json];
}
export const projectBlob = (project, audio, voice) => new Blob(packProject(project, audio, voice), { type: 'application/octet-stream' });
export const isProject = (bytes) => bytes.length >= 12 && [...MARK].every((ch, i) => bytes[i] === ch.charCodeAt(0)) && (bytes[7] === 49 || bytes[7] === 50);

export function readProject(buffer) {
  const bytes = new Uint8Array(buffer);
  if (!isProject(bytes)) return null;
  const size = new DataView(buffer).getUint32(8, true);
  if (size > MAX_JSON || 12 + size > bytes.length) return null;
  try {
    const { kind, data, audioBytes } = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + size)));
    if (typeof kind !== 'string' || !data || typeof data !== 'object') return null;
    if (bytes[7] === 49) return { kind, data, audio: buffer.slice(12 + size), voice: null };
    const middle = 12 + size + audioBytes;
    return Number.isInteger(audioBytes) && audioBytes > 0 && middle <= bytes.length ? { kind, data, audio: buffer.slice(12 + size, middle), voice: middle < bytes.length ? buffer.slice(middle) : null } : null;
  } catch { return null; }
}
