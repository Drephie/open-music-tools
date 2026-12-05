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
 */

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
  return { denied: deniedKey, insecure: 'camInsecure', 'no-device': 'camNone', busy: 'camBusy' }[mediaErrorReason(err)] || 'camFailed';
}
