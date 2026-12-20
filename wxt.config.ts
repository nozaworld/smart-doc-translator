import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "Smart Doc Translator",
    description: "Translate English documentation into Japanese while keeping technical terms in English.",
    permissions: ["storage", "activeTab", "scripting", "contextMenus"],
    action: { default_title: "このページを訳す（もう一度押すと原文に戻す）" },
    host_permissions: ["http://localhost:11434/*", "http://127.0.0.1:11434/*"],
  },
});
