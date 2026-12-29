/* shared/youtube.js: a YouTube video in the page, in YouTube's own player
 * (youtube-nocookie.com). Nothing is loaded from YouTube before load(). Used by the
 * Chord Finder, the Karaoke Maker and Learn a Song, which listen to the video from this same tab
 * (listen in ./analysis.js, recordSong in ./video-song.js). The whole way, from the
 * link to the result: python3 tests/tools/video-test.py
 *
 *   youtubeId(text) -> the video's 11 letters, or '' when it isn't a YouTube link
 *   createYouTube(frame, { onLength }) -> yt      frame: an empty <iframe>
 *     yt.load(text)   shows the video of this link; false when it isn't one
 *     yt.close()      takes it away
 *     yt.id           '' when there is none
 *     yt.duration, yt.at (s), yt.title   0 and '' until the player tells them;
 *                     onLength(): the length has just become known, or is unknown again
 *     yt.command(func, args)   'playVideo', 'pauseVideo', 'seekTo', …
 *     yt.follow({ listener, from, silent, onState, alive })   the video starts and only the
 *                     song is recorded (recordSong): call it when the listener can hear.
 *                     alive(): false once this listening is over
 *     yt.unfollow()   before a new listening starts
 */
import { recordSong } from './video-song.js';

const PLAYER = 'https://www.youtube-nocookie.com';

export function youtubeId(text) {
  let url;
  try { url = new URL(text.trim().replace(/^(?!https?:\/\/)/i, 'https://')); } catch { return ''; }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = '';
  if (host === 'youtu.be') id = url.pathname.split('/')[1] || '';
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') || (url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/) || [])[1] || '';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
}

export function createYouTube(frame, { onLength = () => {} } = {}) {
  let id = '', duration = 0, at = 0, title = '', sound = {}, asking = 0; // sound: { muted, volume }
  let tellSong = null, alive = () => false; // what the player says goes here while a video is being heard
  // Commands go to the player by postMessage.
  const post = (message) => { if (id && frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify(message), PLAYER); };
  const command = (func, args = []) => post({ event: 'command', func, args });
  // A new video: the player is asked to tell about itself until it answers. Not only
  // once its page has loaded, which on a slow computer comes after it already plays.
  function ask() {
    duration = at = 0; title = ''; sound = {}; onLength();
    const mine = id;
    clearInterval(asking);
    asking = setInterval(() => { if (mine === id && frame.contentWindow) post({ event: 'listening', id: 1 }); else clearInterval(asking); }, 500);
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== PLAYER || e.source !== frame.contentWindow) return;
    let data; try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    const info = data && data.info;
    if (!info || typeof info !== 'object') return;
    clearInterval(asking);
    if (info.muted !== undefined || info.volume !== undefined) sound = { muted: info.muted ?? sound.muted, volume: info.volume ?? sound.volume };
    if (tellSong && alive()) { tellSong(info); return; }
    // An ad may tell its own name and length while it plays.
    const mine = !info.videoData || !info.videoData.video_id || info.videoData.video_id === id;
    if (mine && typeof info.duration === 'number' && info.duration > 0 && (!duration || Math.abs(info.duration - duration) < 2) && info.duration !== duration) { duration = info.duration; onLength(); }
    if (mine && typeof info.currentTime === 'number') at = info.currentTime;
    if (mine && info.videoData && typeof info.videoData.title === 'string') title = info.videoData.title.slice(0, 120);
  });
  return {
    get id() { return id; }, get duration() { return duration; }, get at() { return at; }, get title() { return title; },
    command,
    load(text) {
      const found = youtubeId(text);
      if (!found) return false;
      id = found;
      frame.src = `${PLAYER}/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
      ask();
      return true;
    },
    close() { id = ''; frame.src = 'about:blank'; },
    follow({ listener, from, silent, onState, alive: still }) {
      alive = still;
      tellSong = recordSong({ listener, command, id, duration, from, silent, sound, onState, alive: still });
    },
    unfollow() { tellSong = null; },
  };
}
