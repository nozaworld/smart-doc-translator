import { storage } from "wxt/utils/storage";
import type { SiteGlossary } from "./glossary";
import type { Dictionary } from "./judge";

export const MODELS = ["tev1", "tev1:0.8b"] as const;

export type Model = (typeof MODELS)[number];

export const dictionaryItem = storage.defineItem<Dictionary>("local:dictionary", { fallback: {} });

export const modelItem = storage.defineItem<Model>("local:model", { fallback: "tev1" });

export const tev1CacheItem = storage.defineItem<Record<string, Record<string, number>>>("local:tev1Cache", {
  fallback: {},
});

export const siteGlossaryItem = storage.defineItem<Record<string, SiteGlossary>>("local:siteGlossary", {
  fallback: {},
});
