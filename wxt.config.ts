import { defineConfig } from "wxt";

const OLLAMA_HOSTS = ["http://localhost:11434/*", "http://127.0.0.1:11434/*"];
const E2E_HOSTS = ["http://127.0.0.1/*"];

export default defineConfig({
  manifest: ({ mode }) => ({
    name: "__MSG_extName__",
    description: "__MSG_extDescription__",
    default_locale: "en",
    permissions: ["storage", "activeTab", "scripting", "contextMenus"],
    action: { default_title: "__MSG_actionTitle__" },
    host_permissions: mode === "e2e" ? [...OLLAMA_HOSTS, ...E2E_HOSTS] : OLLAMA_HOSTS,
  }),
});
