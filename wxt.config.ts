import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "__MSG_extName__",
    description: "__MSG_extDescription__",
    default_locale: "en",
    permissions: ["storage", "activeTab", "scripting", "contextMenus"],
    action: { default_title: "__MSG_actionTitle__" },
    host_permissions: ["http://localhost:11434/*", "http://127.0.0.1:11434/*"],
  },
});
