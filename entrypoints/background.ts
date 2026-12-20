import { browser } from "wxt/browser";
import { askTev1 } from "@/lib/judge";
import { isJudgeMessage } from "@/lib/messages";
import { termFromSelection } from "@/lib/selection";
import { dictionaryItem, modelItem } from "@/lib/settings";

const KEEP_MENU_ID = "keep-selection";
const BADGE_MS = 2000;

async function showBadge(tabId: number | undefined, text: string, color: string): Promise<void> {
  if (tabId === undefined) return;
  await browser.action.setBadgeBackgroundColor({ tabId, color });
  await browser.action.setBadgeText({ tabId, text });
  setTimeout(() => void browser.action.setBadgeText({ tabId, text: "" }), BADGE_MS);
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.create({
      id: KEEP_MENU_ID,
      title: browser.i18n.getMessage("keepMenuTitle"),
      contexts: ["selection"],
    });
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== KEEP_MENU_ID) return;
    const term = termFromSelection(info.selectionText ?? "");
    if (!term) {
      await showBadge(tab?.id, "×", "#b3261e");
      return;
    }
    const dictionary = await dictionaryItem.getValue();
    await dictionaryItem.setValue({ ...dictionary, [term]: "keep" });
    await showBadge(tab?.id, "✓", "#1e7e34");
  });

  browser.action.onClicked.addListener(async (tab) => {
    if (tab.id === undefined) return;
    await browser.scripting.executeScript({ target: { tabId: tab.id }, files: ["/content-scripts/translate.js"] });
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isJudgeMessage(message)) return false;
    void (async () => {
      const model = await modelItem.getValue();
      sendResponse(await askTev1(message.hits, model, (input, init) => fetch(input, init)));
    })();
    return true;
  });
});
