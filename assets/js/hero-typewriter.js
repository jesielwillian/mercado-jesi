(() => {
  const heading = document.querySelector('.hero-typewriter');
  const textElement = heading?.querySelector('.hero-typewriter-text');
  if (!heading || !textElement) return;
  const fullText = 'Sua compra do dia a dia, muito mais fácil.';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;
  let index = 0;
  textElement.textContent = '';
  const type = () => {
    if (index >= fullText.length) {
      // Mantém a frase completa após a digitação.
      return;
    }
    const char = fullText[index++];
    textElement.textContent += char;
    window.setTimeout(type, char === ',' ? 220 : char === ' ' ? 45 : 65);
  };
  type();
})();
