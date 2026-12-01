/* Mercado Jesi | hero-typewriter.js | Lógica e comportamento */
(() => {
    const heading = document.querySelector('.hero-typewriter');
    const textElement = heading?.querySelector('.hero-typewriter-text');
    if (!heading || !textElement)
        return;
    const fullText = 'Sua compra do dia\na dia, muito mais fácil.';
    const emphasizedText = 'muito mais fácil.';
    const emphasizedStart = fullText.indexOf(emphasizedText);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
        textElement.innerHTML = 'Sua compra do dia<br>a dia, <em>muito mais fácil.</em>';
        return;
    }
    let index = 0;
    let deleting = false;
    const render = (value) => {
        textElement.replaceChildren();
        const regular = value.slice(0, Math.min(value.length, emphasizedStart));
        const emphasized = value.slice(emphasizedStart);
        const lines = regular.split('\n');
        lines.forEach((line, i) => {
            if (i > 0)
                textElement.appendChild(document.createElement('br'));
            textElement.appendChild(document.createTextNode(line));
        });
        if (emphasized) {
            const em = document.createElement('em');
            em.textContent = emphasized;
            textElement.appendChild(em);
        }
    };
    const tick = () => {
        if (!deleting) {
            index++;
            render(fullText.slice(0, index));
            if (index >= fullText.length) {
                deleting = true;
                window.setTimeout(tick, 1800);
                return;
            }
            window.setTimeout(tick, fullText[index - 1] === ',' ? 220 : fullText[index - 1] === ' ' ? 45 : 65);
        }
        else {
            index--;
            render(fullText.slice(0, index));
            if (index <= 0) {
                deleting = false;
                window.setTimeout(tick, 500);
                return;
            }
            window.setTimeout(tick, 32);
        }
    };
    textElement.textContent = '';
    tick();
})();
