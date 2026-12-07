/* Mercado Jesi | JesiBot */
const HISTORY_LIMIT = 10;
const history = [];
const icon = (name) => `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
function mountJesiBot() {
  if (document.querySelector("#jesibot-root")) return;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "/assets/css/chatbot.css";
  document.head.append(css);
  const root = document.createElement("div");
  root.id = "jesibot-root";
  root.innerHTML = `
    <button class="jesibot-fab" id="jesibot-toggle" type="button" aria-label="Abrir assistente virtual" aria-expanded="false" aria-controls="jesibot-panel">
      ${icon("fa-comments")}<span class="jesibot-fab-dot"></span>
    </button>
    <section class="jesibot-panel" id="jesibot-panel" aria-label="Atendimento virtual" aria-hidden="true">
      <header class="jesibot-head">
        <span class="jesibot-avatar">${icon("fa-basket-shopping")}</span>
        <div class="jesibot-head-copy"><strong>JesiBot</strong><small><span></span> Assistente virtual do Mercado Jesi</small></div>
        <button class="jesibot-close" id="jesibot-close" type="button" aria-label="Fechar conversa">${icon("fa-xmark")}</button>
      </header>
      <div class="jesibot-messages" id="jesibot-messages" role="log" aria-live="polite" aria-relevant="additions">
        <div class="jesibot-message bot"><span>Olá! 👋 Sou o JesiBot, assistente virtual do Mercado Jesi. Posso ajudar você a encontrar produtos, consultar informações da loja e acompanhar sua compra. O que deseja saber?</span></div>
      </div>
      <div class="jesibot-suggestions" id="jesibot-suggestions">
        <button type="button" data-question="Quais produtos vocês têm?">Ver produtos</button>
        <button type="button" data-question="Como funciona a entrega?">Entrega</button>
        <button type="button" data-question="Como acompanho meu pedido?">Meu pedido</button>
      </div>
      <form class="jesibot-form" id="jesibot-form">
        <label class="jesibot-sr-only" for="jesibot-input">Digite sua mensagem</label>
        <input id="jesibot-input" name="message" type="text" maxlength="2000" placeholder="Digite sua dúvida..." autocomplete="off" required>
        <button type="submit" aria-label="Enviar mensagem">${icon("fa-paper-plane")}</button>
      </form>
      <div class="jesibot-foot">As respostas podem levar alguns segundos.</div>
    </section>`;
  document.body.append(root);
  const panel = root.querySelector("#jesibot-panel");
  const toggle = root.querySelector("#jesibot-toggle");
  const input = root.querySelector("#jesibot-input");
  const form = root.querySelector("#jesibot-form");
  const messages = root.querySelector("#jesibot-messages");
  const suggestions = root.querySelector("#jesibot-suggestions");
  const close = () => {
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Abrir assistente virtual");
  };
  const open = () => {
    panel.classList.add("is-open");
    panel.setAttribute("aria-hidden", "false");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "Fechar assistente virtual");
    input.focus();
  };
  const addMessage = (text, type) => {
    const item = document.createElement("div");
    item.className = `jesibot-message ${type}`;
    const bubble = document.createElement("span");
    bubble.textContent = text;
    item.append(bubble);
    messages.append(item);
    messages.scrollTop = messages.scrollHeight;
    return item;
  };
  const send = async (raw) => {
    const message = String(raw || "").trim();
    if (!message || form.dataset.busy === "true") return;
    suggestions.hidden = true;
    addMessage(message, "user");
    history.push({ role: "user", text: message });
    const typing = document.createElement("div");
    typing.className = "jesibot-message bot jesibot-typing";
    typing.setAttribute("aria-label", "JesiBot está digitando");
    typing.innerHTML = "<span><i></i><i></i><i></i></span>";
    messages.append(typing);
    messages.scrollTop = messages.scrollHeight;
    form.dataset.busy = "true";
    form.querySelector("button").disabled = true;
    input.disabled = true;
    try {
      const response = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history: history.slice(0, -1).slice(-HISTORY_LIMIT),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || "Não foi possível responder agora.");
      const reply =
        String(data.reply || "").trim() ||
        "Não consegui formular uma resposta. Tente novamente.";
      typing.remove();
      addMessage(reply, "bot");
      history.push({ role: "model", text: reply });
      if (history.length > HISTORY_LIMIT * 2)
        history.splice(0, history.length - HISTORY_LIMIT * 2);
    } catch (error) {
      typing.remove();
      addMessage(
        error.message ||
          "Atendimento temporariamente indisponível. Tente novamente.",
        "bot error",
      );
    } finally {
      form.dataset.busy = "false";
      form.querySelector("button").disabled = false;
      input.disabled = false;
      input.focus();
    }
  };
  toggle.addEventListener("click", () =>
    panel.classList.contains("is-open") ? close() : open(),
  );
  root.querySelector("#jesibot-close").addEventListener("click", close);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value;
    input.value = "";
    send(value);
  });
  suggestions.addEventListener("click", (event) => {
    const button = event.target.closest("[data-question]");
    if (button) send(button.dataset.question);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel.classList.contains("is-open")) close();
  });
}
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", mountJesiBot, { once: true });
else mountJesiBot();
