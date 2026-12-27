import { setAndroidLauncherIcon } from '../../shared/services/androidBridge';

export function applyFestiveIcon(enabled: boolean): void {
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) {
    const file = enabled ? 'app-icon-winter.svg' : 'app-icon.svg';
    icon.href = new URL(file, icon.href).toString();
  }
  setAndroidLauncherIcon(enabled ? 'winter' : 'default');
}
