export type Doc = { title: string; paragraphs: string[] };

export const DOCS: Record<string, Doc> = {
  "/": {
    title: "Getting started",
    paragraphs: [
      "This guide explains how to install the server on your machine.",
      "Run the command below and wait until the setup finishes.",
    ],
  },
  "/workflows": {
    title: "Workflow basics",
    paragraphs: [
      "A Workflow is a function that defines the steps of your application.",
      "Each step runs on a Worker that polls the server for new tasks.",
    ],
  },
};
