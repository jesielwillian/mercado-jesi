/* Mercado Jesi | date-calendar-icons.js | Lógica e comportamento */
// Padroniza o ícone dos campos de data em todas as telas, inclusive formulários dinâmicos.
const STYLE_ID = "global-date-calendar-style";
if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
    .js-date-calendar-wrap {
      position: relative;
      display: block;
      width: 100%;
      min-width: 0;
    }
    .js-date-calendar-wrap > input[type="date"],
    .js-date-calendar-wrap > input[type="datetime-local"] {
      width: 100%;
      padding-right: 42px !important;
      appearance: none;
      -webkit-appearance: none;
      background-image: none !important;
      cursor: pointer;
    }
    .js-date-calendar-wrap > input[type="date"]::-webkit-inner-spin-button,
    .js-date-calendar-wrap > input[type="datetime-local"]::-webkit-inner-spin-button {
      display: none;
      -webkit-appearance: none;
    }
    .js-date-calendar-wrap > .js-date-calendar-icon {
      position: absolute;
      right: 13px;
      top: 50%;
      transform: translateY(-50%);
      color: #176b43;
      font-size: 17px;
      pointer-events: none;
    }
    .js-date-calendar-wrap > input[type="date"]::-webkit-calendar-picker-indicator,
    .js-date-calendar-wrap > input[type="datetime-local"]::-webkit-calendar-picker-indicator {
      position: absolute;
      right: 0;
      width: 42px;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }
  `;
    document.head.appendChild(style);
}
function addCalendarIcon(input) {
    if (!(input instanceof HTMLInputElement))
        return;
    if (!["date", "datetime-local"].includes(input.type))
        return;
    if (input.closest(".ba-date-wrap, .ops-date-wrap, .js-date-calendar-wrap"))
        return;
    const wrapper = document.createElement("span");
    wrapper.className = "js-date-calendar-wrap";
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-calendar-days js-date-calendar-icon";
    icon.setAttribute("aria-hidden", "true");
    wrapper.appendChild(icon);
}
function scanDateInputs(root = document) {
    if (root instanceof HTMLInputElement)
        addCalendarIcon(root);
    root.querySelectorAll?.('input[type="date"], input[type="datetime-local"]').forEach(addCalendarIcon);
}
scanDateInputs();
const observer = new MutationObserver(records => {
    for (const record of records) {
        record.addedNodes.forEach(node => {
            if (node.nodeType === Node.ELEMENT_NODE)
                scanDateInputs(node);
        });
        if (record.type === "attributes" && record.target instanceof HTMLInputElement) {
            addCalendarIcon(record.target);
        }
    }
});
observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["type"]
});
