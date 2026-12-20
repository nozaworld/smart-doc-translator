import type { SiteGlossary } from "@/lib/glossary";
import type { Decision, Dictionary } from "@/lib/judge";
import { dictionaryItem, MODELS, type Model, modelItem, siteGlossaryItem } from "@/lib/settings";

const LABELS: Record<Decision, string> = { keep: "英語のまま残す", translate: "訳す" };

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id}がない`);
  return found as T;
}

function status(text: string): void {
  element("status").textContent = text;
}

function render(dictionary: Dictionary): void {
  const body = element<HTMLTableSectionElement>("entries");
  body.replaceChildren();
  for (const term of Object.keys(dictionary).sort((a, b) => a.localeCompare(b))) {
    const decision = dictionary[term];
    if (!decision) continue;
    const row = document.createElement("tr");
    const termCell = document.createElement("td");
    termCell.textContent = term;
    const decisionCell = document.createElement("td");
    decisionCell.textContent = LABELS[decision];
    const actionCell = document.createElement("td");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "削除する";
    remove.addEventListener("click", async () => {
      const current = await dictionaryItem.getValue();
      delete current[term];
      await dictionaryItem.setValue(current);
      render(current);
      status(`「${term}」を削除した．`);
    });
    actionCell.append(remove);
    row.append(termCell, decisionCell, actionCell);
    body.append(row);
  }
}

function renderGlossaries(glossaries: Record<string, SiteGlossary>): void {
  const body = element<HTMLTableSectionElement>("glossaries");
  body.replaceChildren();
  for (const host of Object.keys(glossaries).sort()) {
    const glossary = glossaries[host];
    if (!glossary) continue;
    const row = document.createElement("tr");
    const hostCell = document.createElement("td");
    hostCell.textContent = host;
    const countCell = document.createElement("td");
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `${glossary.terms.length}語`;
    details.append(summary, document.createTextNode(glossary.terms.join("，")));
    countCell.append(details);
    const urlCell = document.createElement("td");
    urlCell.textContent = glossary.url ?? "見つからなかった";
    const actionCell = document.createElement("td");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "削除する";
    remove.addEventListener("click", async () => {
      const current = await siteGlossaryItem.getValue();
      delete current[host];
      await siteGlossaryItem.setValue(current);
      renderGlossaries(current);
      status(`${host}のグロッサリーを削除した．`);
    });
    actionCell.append(remove);
    row.append(hostCell, countCell, urlCell, actionCell);
    body.append(row);
  }
}

async function main(): Promise<void> {
  renderGlossaries(await siteGlossaryItem.getValue());
  const select = element<HTMLSelectElement>("model");
  for (const model of MODELS) select.add(new Option(model, model));
  select.value = await modelItem.getValue();
  select.addEventListener("change", async () => {
    await modelItem.setValue(select.value as Model);
    status(`モデルを${select.value}にした．`);
  });

  render(await dictionaryItem.getValue());
  dictionaryItem.watch((dictionary) => render(dictionary));
  element<HTMLFormElement>("add").addEventListener("submit", async (event) => {
    event.preventDefault();
    const term = element<HTMLInputElement>("term").value.trim();
    const decision = element<HTMLSelectElement>("decision").value as Decision;
    if (term.length === 0) return;
    const current = await dictionaryItem.getValue();
    current[term] = decision;
    await dictionaryItem.setValue(current);
    render(current);
    element<HTMLInputElement>("term").value = "";
    status(`「${term}」を${LABELS[decision]}語として追加した．`);
  });
}

void main();
