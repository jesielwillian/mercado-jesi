/* Mercado Jesi | Aplicação do tema premium sem interferir em controles de navegação/estado */
(() => {
  "use strict";

  const BUTTON_SELECTOR = [
    "button:not(.category-card):not(.product-favorite-button):not(.customer-favorite-button)",
    'a.primary-button',
    'a[class*="button"]',
    'a[role="button"]'
  ].join(",");

  const EXCLUDED = [
    ".nav-item", ".notification-button", ".notification-close",
    ".notification-footer", ".mobile-menu", ".sidebar-bottom button",
    ".customer-auth-tabs button", ".customer-tabs button",
    ".password-peek", ".customer-text-button", ".category-card",
    ".product-favorite-button", ".customer-favorite-button"
  ].join(",");

  const applyTheme = (element) => {
    if (!(element instanceof HTMLElement) || element.matches(EXCLUDED)) return;
    if (element.dataset.mjThemeApplied === "1") return;
    element.classList.add("mj-btn-theme");
    element.dataset.mjThemeApplied = "1";
  };

  const scan = (scope = document) => {
    if (scope.matches?.(BUTTON_SELECTOR)) applyTheme(scope);
    scope.querySelectorAll?.(BUTTON_SELECTOR).forEach(applyTheme);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => scan());
  } else {
    scan();
  }

  new MutationObserver((mutations) => {
    mutations.forEach(({ addedNodes }) => {
      addedNodes.forEach((node) => {
        if (node instanceof HTMLElement) scan(node);
      });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
