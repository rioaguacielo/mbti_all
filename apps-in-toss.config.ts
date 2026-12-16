import { defineConfig } from "@apps-in-toss/web-framework/config";

export default defineConfig({
  appName: "modu-mbti",
  permissions: [],
  navigationBar: { withBackButton: true, withHomeButton: true },
  webView: { overScrollMode: "never" },
  webBundleDir: "dist",
});
