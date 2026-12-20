import { storage } from "wxt/utils/storage";
import type { Dictionary } from "./judge";

export const MODELS = ["tev1", "tev1:0.8b"] as const;

export type Model = (typeof MODELS)[number];

export const dictionaryItem = storage.defineItem<Dictionary>("local:dictionary", { fallback: {} });

export const modelItem = storage.defineItem<Model>("local:model", { fallback: "tev1" });
