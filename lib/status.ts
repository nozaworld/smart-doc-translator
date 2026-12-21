const STATUS_ID = "smart-doc-translator-status";

export type StatusBox = {
  show(text: string): void;
  button(label: string, onClick: () => void): void;
  hideLater(ms?: number): void;
};

export function statusBox(doc: Document): StatusBox {
  let box = doc.getElementById(STATUS_ID);
  if (!box) {
    box = doc.createElement("div");
    box.id = STATUS_ID;
    box.setAttribute("role", "status");
    Object.assign(box.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483647",
      maxWidth: "360px",
      padding: "10px 14px",
      borderRadius: "8px",
      background: "#1f2933",
      color: "#f5f7fa",
      font: "14px/1.5 system-ui, sans-serif",
      boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
    });
    doc.body.append(box);
  }
  const target = box;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    show(text) {
      clearTimeout(timer);
      target.style.display = "block";
      target.replaceChildren(doc.createTextNode(text));
    },
    button(label, onClick) {
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = label;
      Object.assign(button.style, { display: "block", marginTop: "8px", font: "inherit", cursor: "pointer" });
      button.addEventListener("click", onClick, { once: true });
      target.append(button);
    },
    hideLater(ms = 4000) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        target.style.display = "none";
      }, ms);
    },
  };
}

export function isStatusNode(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest(`#${STATUS_ID}`) != null;
}
