/* Mercado Jesi | header-scroll.js | Lógica e comportamento */
(() => {
    const header = document.querySelector(".site-header");
    if (!header)
        return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const compactAfter = 100;
    const directionThreshold = 3;
    let previousY = Math.max(0, window.scrollY);
    let ticking = false;
    const updateHeader = () => {
        const currentY = Math.max(0, window.scrollY);
        const difference = currentY - previousY;
        if (currentY <= compactAfter) {
            header.classList.remove("is-compact");
        }
        else if (difference > directionThreshold) {
            header.classList.add("is-compact");
        }
        else if (difference < -directionThreshold) {
            header.classList.remove("is-compact");
        }
        previousY = currentY;
        ticking = false;
    };
    window.addEventListener("scroll", () => {
        if (ticking)
            return;
        ticking = true;
        window.requestAnimationFrame(updateHeader);
    }, { passive: true });
    if (reduceMotion)
        header.classList.add("motion-reduced");
})();
