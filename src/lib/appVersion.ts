import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import packageJson from "../../package.json";

export const packageVersion = packageJson.version;

export interface AppVersionInfo {
  version: string;
  build: string;
}

export async function getCurrentAppVersionInfo(): Promise<AppVersionInfo> {
  if (!Capacitor.isNativePlatform()) return { version: packageVersion, build: "" };

  try {
    const appInfo = await App.getInfo();
    return {
      version: appInfo.version || packageVersion,
      build: appInfo.build || "",
    };
  } catch (error) {
    console.error("Could not read the installed app version.", error);
    return { version: packageVersion, build: "" };
  }
}

export async function getCurrentAppVersion(): Promise<string> {
  return (await getCurrentAppVersionInfo()).version;
}
