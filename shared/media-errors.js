/* shared/media-errors.js: why a camera or microphone couldn't start, read the
 * same way in every tool, so the person is told the right fix (a missing
 * camera is not a blocked one).
 *
 *   mediaErrorReason(err)  from a getUserMedia / getDisplayMedia error:
 *     'insecure'   the page is not https (or localhost)
 *     'denied'     the person or the browser said no (or the picking was cancelled)
 *     'no-device'  no camera or microphone found
 *     'busy'       another app is using it
 *     'failed'     anything else
 *   cameraErrorKey(err, deniedKey)  the HUB_STRINGS key (shared/ui/strings.js)
 *     telling the person what to do about a camera that didn't start:
 *     deniedKey (the tool's own "set the camera to Allow" text, which names
 *     the tool) when it was refused, else camInsecure, camNone, camBusy or
 *     camFailed.
 *     With a mouse the refused text is the shared camDenied (click, not tap).
 *   systemRefused(err)  true when the computer itself, not the person or the site's
 *     setting, keeps the browser from it (Chrome: "Permission denied by system").
 */

export const withMouse = () => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
export const systemRefused = (err) => !!err && err.name === 'NotAllowedError' && /system/i.test(err.message || '');

export function mediaErrorReason(err) {
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
  switch (err && err.name) {
    case 'NotAllowedError': case 'SecurityError': case 'PermissionDeniedError': return 'denied';
    case 'NotFoundError': case 'DevicesNotFoundError': case 'OverconstrainedError': return 'no-device';
    case 'NotReadableError': case 'TrackStartError': case 'AbortError': return 'busy';
    default: return 'failed';
  }
}

export function cameraErrorKey(err, deniedKey) {
  return { denied: withMouse() ? 'camDenied' : deniedKey, insecure: 'camInsecure', 'no-device': 'camNone', busy: 'camBusy' }[mediaErrorReason(err)] || 'camFailed';
}
