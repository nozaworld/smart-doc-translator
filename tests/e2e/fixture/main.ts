import { createElement as h, type MouseEvent, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { DOCS } from "./docs";

function Link(props: { to: string; label: string; go: (to: string) => void }) {
  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    props.go(props.to);
  };
  return h("a", { href: props.to, onClick }, props.label);
}

function App() {
  const [path, setPath] = useState(location.pathname);
  const [details, setDetails] = useState(false);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  const go = (to: string) => {
    history.pushState(null, "", to);
    setPath(to);
  };
  const doc = DOCS[path] ?? DOCS["/"];
  return h(
    "div",
    null,
    h(
      "nav",
      null,
      h(Link, { to: "/", label: "Home", go }),
      " ",
      h(Link, { to: "/workflows", label: "Workflows", go }),
      " ",
      h("button", { type: "button", onClick: () => setDetails(!details) }, "Details"),
    ),
    h(
      "main",
      null,
      h(
        "article",
        { key: path },
        h("h1", null, doc?.title),
        ...(doc?.paragraphs ?? []).map((text) => h("p", { key: text }, text)),
        h(
          "p",
          { id: "details" },
          details ? "The cache keeps every result for a day. " : null,
          "Logs are kept for a week.",
        ),
      ),
    ),
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(h(App));
