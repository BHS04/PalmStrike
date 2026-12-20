/**
 * Shared camera / microphone access helpers.
 *
 * Both calls to getUserMedia start synchronously (so the browser keeps the
 * click's user-activation and shows its permission prompt) and every failure is
 * turned into a MediaAccessError that tells the player what to do next.
 */

export type MediaKind = 'camera' | 'microphone';

export type MediaErrorCode =
  | 'insecure'
  | 'denied'
  | 'blocked'
  | 'not_found'
  | 'busy'
  | 'unknown';

type FeaturePolicyLike = {
  allowsFeature?: (feature: string, origin?: string) => boolean;
};

export class MediaAccessError extends Error {
  public readonly kind: MediaKind;
  public readonly code: MediaErrorCode;
  /** Short upper-case text for the on-screen callout. */
  public readonly short: string;
  /** DOMException name of the underlying failure, if any. */
  public readonly domName: string;

  constructor(kind: MediaKind, cause: unknown) {
    const info = describeMediaError(kind, cause);
    super(info.long);
    this.name = 'MediaAccessError';
    this.kind = kind;
    this.code = info.code;
    this.short = info.short;
    this.domName = errorName(cause);
    this.cause = cause;
  }
}

function errorName(err: unknown): string {
  if (err instanceof MediaAccessError) return err.domName;
  if (typeof err === 'object' && err !== null && 'name' in err) {
    return String((err as { name: unknown }).name);
  }
  return '';
}

/** DOMException name for any camera/mic error (works through MediaAccessError). */
export function mediaErrorName(err: unknown): string {
  return errorName(err);
}

export function mediaApiAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext !== false &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

function isFeaturePolicyBlocked(kind: MediaKind): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    permissionsPolicy?: FeaturePolicyLike;
    featurePolicy?: FeaturePolicyLike;
  };
  const policy = doc.permissionsPolicy ?? doc.featurePolicy;
  if (typeof policy?.allowsFeature !== 'function') return false;
  try {
    return !policy.allowsFeature(kind);
  } catch {
    return false;
  }
}

export function describeMediaError(
  kind: MediaKind,
  err: unknown,
): { code: MediaErrorCode; short: string; long: string } {
  const label = kind === 'camera' ? 'Camera' : 'Microphone';
  const upper = label.toUpperCase();
  const name = errorName(err);

  if (err === null || err === undefined || name === 'TypeError') {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      return {
        code: 'insecure',
        short: 'OPEN THE HTTPS VERSION OF THE GAME',
        long: `${label} needs a secure page. Open the game from its https:// address.`,
      };
    }
  }
  if (isFeaturePolicyBlocked(kind) || name === 'SecurityError') {
    return {
      code: 'blocked',
      short: `${upper} BLOCKED BY THE HOST PAGE - OPEN GAME IN ITS OWN TAB`,
      long: `${label} is blocked by the page hosting the game. Open the game in its own tab or ask the host to allow ${label.toLowerCase()} access.`,
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'denied',
      short: `ALLOW ${upper} IN BROWSER SETTINGS`,
      long: `${label} blocked: click the lock icon in the address bar, allow ${label}, then retry.`,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'not_found',
      short: `NO ${upper} FOUND`,
      long: `No ${label.toLowerCase()} found. Plug one in or check your device settings, then retry.`,
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      code: 'busy',
      short: `${upper} IN USE BY ANOTHER APP`,
      long: `${label} is busy. Close other apps or tabs using it, then retry.`,
    };
  }
  return {
    code: 'unknown',
    short: `${upper} UNAVAILABLE`,
    long: `Could not start the ${label.toLowerCase()}. Check browser and device permissions, then retry.`,
  };
}

function getUserMediaOrNull():
  | ((c: MediaStreamConstraints) => Promise<MediaStream>)
  | null {
  if (!mediaApiAvailable()) return null;
  return navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
}

/** Call directly from a click handler. Falls back to unconstrained video if the device rejects the ideal size. */
export function requestCameraStream(): Promise<MediaStream> {
  const gum = getUserMediaOrNull();
  if (!gum) return Promise.reject(new MediaAccessError('camera', null));
  return gum({
    video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
    audio: false,
  }).catch((err: unknown) => {
    const name = errorName(err);
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return gum({ video: true, audio: false }).catch((e: unknown) => {
        throw new MediaAccessError('camera', e);
      });
    }
    throw new MediaAccessError('camera', err);
  });
}

/** Call directly from a click handler. Falls back to plain audio if processing constraints are rejected. */
export function requestMicStream(): Promise<MediaStream> {
  const gum = getUserMediaOrNull();
  if (!gum) return Promise.reject(new MediaAccessError('microphone', null));
  return gum({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false,
  }).catch((err: unknown) => {
    const name = errorName(err);
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return gum({ audio: true, video: false }).catch((e: unknown) => {
        throw new MediaAccessError('microphone', e);
      });
    }
    throw new MediaAccessError('microphone', err);
  });
}
