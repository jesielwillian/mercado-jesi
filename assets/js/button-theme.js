/* Mercado Jesi | Aplicação automática do tema dos botões */
(() => {
    "use strict";

    const BUTTON_SELECTOR = [
        "button:not(.category-card):not(.product-favorite-button):not(.customer-favorite-button)",
        'a.primary-button',
        'a[class*="button"]',
        'a[role="button"]'
    ].join(",");

    const applyTheme = (element) => {
        if (!(element instanceof HTMLElement)) return;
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
    }).observe(document.documentElement, {
        childList: true,
        subtree: true
    });
})();
