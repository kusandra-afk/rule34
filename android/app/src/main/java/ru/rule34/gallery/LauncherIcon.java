package ru.rule34.gallery;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;

final class LauncherIcon {
    private LauncherIcon() {}

    static void apply(Context ctx, boolean winter) {
        try {
            PackageManager pm = ctx.getPackageManager();
            ComponentName defaultAlias = new ComponentName(ctx, ctx.getPackageName() + ".LauncherDefault");
            ComponentName winterAlias = new ComponentName(ctx, ctx.getPackageName() + ".LauncherWinter");

            boolean defaultEnabled = isEnabled(
                    pm.getComponentEnabledSetting(defaultAlias), true);
            boolean winterEnabled = isEnabled(
                    pm.getComponentEnabledSetting(winterAlias), false);
            boolean wantWinter = winter;

            ComponentName wanted = wantWinter ? winterAlias : defaultAlias;
            boolean wantedEnabled = wantWinter ? winterEnabled : defaultEnabled;
            if (!wantedEnabled) {
                pm.setComponentEnabledSetting(
                        wanted, PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                        PackageManager.DONT_KILL_APP);
            }

            ComponentName other = wantWinter ? defaultAlias : winterAlias;
            boolean otherEnabled = wantWinter ? defaultEnabled : winterEnabled;
            if (otherEnabled) {
                pm.setComponentEnabledSetting(
                        other, PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP);
            }
        } catch (Exception ignored) {
        }
    }

    private static boolean isEnabled(int state, boolean manifestDefault) {
        if (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT) return manifestDefault;
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }
}
