import path from "node:path";
import { type BrowserContext, test as base, chromium, expect, type Page, type Worker } from "@playwright/test";
import { FAKE_MARK } from "../../lib/fake-translator";
import { FIXTURE_URL } from "../../playwright.config";
import { DOCS } from "./fixture/docs";

const EXTENSION = path.resolve(".output/chrome-mv3-e2e");

type ChromeApi = {
  tabs: { query(query: { url: string }): Promise<{ id?: number }[]> };
  scripting: { executeScript(options: { target: { tabId: number }; files: string[] }): Promise<unknown> };
};

type Fixtures = { context: BrowserContext; worker: Worker; errors: string[]; page: Page };

const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwrightのfixtureは第1引数を分割代入で受け取る
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use(worker);
  },
  page: async ({ context }, use) => {
    await use(context.pages()[0] ?? (await context.newPage()));
  },
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await use(errors);
  },
});

async function pressButton(worker: Worker): Promise<void> {
  await worker.evaluate(async (url) => {
    const chrome = (globalThis as unknown as { chrome: ChromeApi }).chrome;
    const [tab] = await chrome.tabs.query({ url: `${url}/*` });
    if (tab?.id === undefined) throw new Error("見本のタブがない");
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["/content-scripts/translate.js"] });
  }, FIXTURE_URL);
}

const home = DOCS["/"];
const workflows = DOCS["/workflows"];

test("訳した後に遷移すると，移った先のページも訳す", async ({ page, worker, errors }) => {
  await page.goto(FIXTURE_URL);
  await pressButton(worker);
  await expect(page.locator("article p").first()).toContainText(FAKE_MARK);

  await page.getByRole("link", { name: "Workflows" }).click();
  await expect(page.locator("article h1")).toContainText(FAKE_MARK);
  await expect(page.locator("article p").first()).toContainText(FAKE_MARK);
  await expect(page.locator("article p").first()).toContainText(workflows?.paragraphs[0] ?? "");

  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.locator("article p").first()).toContainText(FAKE_MARK);
  await expect(page.locator("article p").first()).toContainText(home?.paragraphs[0] ?? "");
  expect(errors).toEqual([]);
});

test("遷移の後にもう一度押すと原文に戻り，その後の遷移では訳さない", async ({ page, worker, errors }) => {
  await page.goto(FIXTURE_URL);
  await pressButton(worker);
  await expect(page.locator("article p").first()).toContainText(FAKE_MARK);
  await page.getByRole("link", { name: "Workflows" }).click();
  await expect(page.locator("article p").first()).toContainText(FAKE_MARK);

  await pressButton(worker);
  await expect(page.locator("article p").first()).toHaveText(workflows?.paragraphs[0] ?? "");
  await expect(page.locator("article h1")).toHaveText(workflows?.title ?? "");

  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.locator("article h1")).toHaveText(home?.title ?? "");
  await page.waitForTimeout(1000);
  await expect(page.locator("article p").first()).toHaveText(home?.paragraphs[0] ?? "");
  expect(errors).toEqual([]);
});

test("訳した段落をReactが書き換えても，ページが止まらない", async ({ page, worker, errors }) => {
  await page.goto(FIXTURE_URL);
  await pressButton(worker);
  await expect(page.locator("#details")).toContainText(FAKE_MARK);

  await page.getByRole("button", { name: "Details" }).click();
  await expect(page.locator("#details")).toContainText(`${FAKE_MARK}The cache keeps`);
  await page.getByRole("button", { name: "Details" }).click();
  await expect(page.locator("#details")).not.toContainText("The cache keeps");
  await expect(page.locator("#details")).toContainText(`${FAKE_MARK}Logs are kept`);
  await page.getByRole("link", { name: "Workflows" }).click();
  await expect(page.locator("article h1")).toContainText(FAKE_MARK);
  expect(errors).toEqual([]);
});
