/* shared/project-file.js: a song project as one file (.omt, "Open Music Tools"):
 * the song's own sound file and what a tool knows about it, to open again later
 * or on another device. Made and read on the device. Pure but for Blob.
 * Tested by tests/chord-finder.html (and, without Blobs, jsc).
 *
 *   packProject({ kind, data }, audioBytes | null) -> [parts for new Blob(...)]
 *     kind: the tool ('chord-finder'); data: anything JSON can hold
 *   projectBlob({ kind, data }, audio: Blob | null) -> Blob
 *   isProject(bytes) -> do the first bytes say so?
 *   readProject(ArrayBuffer) -> { kind, data, audio: ArrayBuffer }  or null when it
 *     isn't one or is broken. data came from a file, maybe somebody else's:
 *     check every value before using it.
 *
 * The file: "OMTSONG1", the length of the JSON (4 bytes, the smallest first),
 * the JSON (UTF-8: { kind, data }), then the sound file as it was. The Jam
 * Machine's .omt files are plain JSON, so one is never taken for the other.
 */
const MARK = 'OMTSONG1', MAX_JSON = 20e6;

export function packProject({ kind, data }, audio) {
  const json = new TextEncoder().encode(JSON.stringify({ kind, data })), head = new Uint8Array(12);
  for (let i = 0; i < 8; i++) head[i] = MARK.charCodeAt(i);
  new DataView(head.buffer).setUint32(8, json.length, true);
  return audio ? [head, json, audio] : [head, json];
}
export const projectBlob = (project, audio) => new Blob(packProject(project, audio), { type: 'application/octet-stream' });
export const isProject = (bytes) => bytes.length >= 12 && [...MARK].every((ch, i) => bytes[i] === ch.charCodeAt(0));

export function readProject(buffer) {
  const bytes = new Uint8Array(buffer);
  if (!isProject(bytes)) return null;
  const size = new DataView(buffer).getUint32(8, true);
  if (size > MAX_JSON || 12 + size > bytes.length) return null;
  try {
    const { kind, data } = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + size)));
    return typeof kind === 'string' && data && typeof data === 'object' ? { kind, data, audio: buffer.slice(12 + size) } : null;
  } catch { return null; }
}
