import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.unhngd.miko",
  appName: "Doraemon",
  webDir: "dist",
  plugins: {
    // Inject real system-bar/cutout insets; older WebViews already padded natively report zero.
    SystemBars: { insetsHandling: "css", style: "LIGHT" },
  },
};

export default config;
