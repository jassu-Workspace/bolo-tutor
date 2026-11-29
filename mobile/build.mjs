// Builds the website for the app, copies it into the Android project and makes a debug APK.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";

const mobile = import.meta.dirname;
const web = path.join(mobile, "..", "web-app");
const server = (process.env.VITE_API_BASE ?? "").trim().replace(/\/+$/, "");

// The app sends students' words to this address, so it must be stated and encrypted.
// Plain http is accepted for this computer only (with `adb reverse`).
if (!/^(https:\/\/[^\s/]+|http:\/\/localhost(:\d+)?)$/.test(server)) {
  console.error(
    "Set VITE_API_BASE to your server address, for example https://your-service.onrender.com",
  );
  process.exit(1);
}

const sdk =
  process.env.ANDROID_HOME ??
  path.join(process.env.LOCALAPPDATA ?? path.join(process.env.HOME ?? "", "Android"), "Android", "Sdk");
if (!existsSync(sdk)) {
  console.error(`Android SDK not found at ${sdk}. Set ANDROID_HOME.`);
  process.exit(1);
}

const env = { ...process.env, VITE_API_BASE: server, ANDROID_HOME: sdk };
const run = (command, cwd) => execSync(command, { cwd, env, stdio: "inherit" });

run("npm run build", web);
run("npx cap sync android", mobile);
const gradlew = process.platform === "win32" ? ".\\gradlew.bat" : "./gradlew";
run(`${gradlew} assembleDebug --console=plain`, path.join(mobile, "android"));

const out = path.join(mobile, "out", "vaani-tutor-debug.apk");
mkdirSync(path.dirname(out), { recursive: true });
copyFileSync(path.join(mobile, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk"), out);
console.log(`\nAPK: ${out} (${(statSync(out).size / 1e6).toFixed(1)} MB), server: ${server}`);
