type CapacitorLike = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
};

export const platformLabel: string = (() => {
  const capacitor = (window as unknown as { Capacitor?: CapacitorLike })
    .Capacitor;
  if (capacitor?.isNativePlatform?.() && capacitor.getPlatform) {
    switch (capacitor.getPlatform()) {
      case 'android':
        return 'Android app';
      case 'ios':
        return 'iOS app';
      default:
        break;
    }
  }

  switch (window.hop?.platform) {
    case 'linux':
      return 'Linux desktop';
    case 'android':
      return 'Android';
    case 'win32':
      return 'Windows desktop';
    case 'darwin':
      return 'macOS desktop';
    default:
      return 'Web preview';
  }
})();
