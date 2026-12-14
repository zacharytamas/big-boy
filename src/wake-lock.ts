export const keepAwake = () => {
  interface Request {
    sentinel?: WakeLockSentinel;
  }
  let request: Request | undefined;

  const release = () => {
    const sentinel = request?.sentinel;
    request = undefined;
    void sentinel?.release();
  };

  const acquire = async () => {
    const owner: Request = {};
    request = owner;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      if (request === owner) {
        owner.sentinel = sentinel;
      } else {
        await sentinel.release();
      }
    } catch {
      if (request === owner) {
        request = undefined;
      }
    }
  };

  const sync = () => {
    if (document.visibilityState !== 'visible') {
      release();
    } else if (
      (!request || request.sentinel?.released) &&
      'wakeLock' in navigator
    ) {
      void acquire();
    }
  };

  sync();
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('pointerup', sync, true);
  document.addEventListener('keydown', sync, true);
  return () => {
    document.removeEventListener('visibilitychange', sync);
    document.removeEventListener('pointerup', sync, true);
    document.removeEventListener('keydown', sync, true);
    release();
  };
};
