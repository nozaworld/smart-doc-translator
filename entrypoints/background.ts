import { browser } from "wxt/browser";
import { askTev1 } from "@/lib/judge";
import { isJudgeMessage } from "@/lib/messages";
import { modelItem } from "@/lib/settings";

export default defineBackground(() => {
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
