import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import packageJson from "../../package.json";

export const packageVersion = packageJson.version;

export async function getCurrentAppVersion(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return packageVersion;

  try {
    const appInfo = await App.getInfo();
    return appInfo.version || packageVersion;
  } catch (error) {
    console.error("Could not read the installed app version.", error);
    return packageVersion;
  }
}
