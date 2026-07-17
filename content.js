// ============================================================
// CRM Quick Product Lookup — content.js
// Intercepta //CODIGO no input do chat e busca dados da planilha
// ============================================================

const APPS_SCRIPT_BASE = "https://script.google.com/macros/s/AKfycbw-lbQW6AgNETH1rBLvZOKmwml7bbPNnEX4uSaYEAT-XMaHJOWqq9o-wc3qCZQjpDgn/exec";

// Padrão: //CODIGO (ex: //TEC1098, //SLIM001, etc.)
const SHORTCUT_PATTERN = /^\/\/([A-Za-z0-9_-]+)$/;

// ---- Toast de feedback ----
function showToast(message, type = "info") {
  const existing = document.getElementById("crm-ext-toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.id = "crm-ext-toast";
  toast.className = `crm-toast crm-toast--${type}`;
  toast.innerHTML = `
    <span class="crm-toast__icon">${type === "success" ? "✓" : type === "error" ? "✗" : "⟳"}</span>
    <span class="crm-toast__text">${message}</span>
  `;
  document.body.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add("crm-toast--visible"));
  setTimeout(() => {
    toast.classList.remove("crm-toast--visible");
    setTimeout(() => toast.remove(), 400);
  }, 3500);
}

// ---- Busca produto na planilha via Apps Script ----
async function fetchProduct(codigo) {
  const url = `${APPS_SCRIPT_BASE}?codigo=${encodeURIComponent(codigo)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  // O Apps Script pode retornar JSON stringificado ou objeto direto
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
    // Se ainda vier como string dentro do JSON, faz segundo parse
    if (typeof data === "string") data = JSON.parse(data);
  } catch {
    throw new Error("Resposta inválida da planilha");
  }

  if (data.nome === "Erro" || data.nome === "Não encontrado") {
    throw new Error(`Produto "${codigo}" não encontrado na planilha`);
  }

  return data; // { nome, descricao, preco }
}

// ---- Seta o valor no input React (MUI) respeitando o controlled state ----
function setNativeValue(element, value) {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value"
  ).set;
  nativeInputValueSetter.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

// ---- Formata a mensagem final ----
function formatMessage(data) {
  const preco = parseFloat(data.preco);
  const precoFormatado = isNaN(preco)
    ? data.preco
    : preco.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  let msg = `*${data.nome}*`;
  if (data.descricao && data.descricao.trim()) {
    msg += `\n${data.descricao}`;
  }
  msg += `\n💰 Valor: ${precoFormatado}`;
  return msg;
}

// ---- Handler principal ----
async function handleShortcut(textarea, codigo) {
  showToast(`Buscando produto ${codigo}…`, "info");

  try {
    const data = await fetchProduct(codigo);
    const message = formatMessage(data);
    setNativeValue(textarea, message);
    textarea.focus();
    // Move cursor pro fim
    textarea.setSelectionRange(message.length, message.length);
    showToast(`Produto encontrado: ${data.nome}`, "success");
  } catch (err) {
    showToast(err.message || "Erro ao buscar produto", "error");
    // Limpa o atalho digitado para não confundir o operador
    setNativeValue(textarea, "");
  }
}

// ---- Observa o input do chat ----
function attachListener(textarea) {
  if (textarea.dataset.crmExtAttached) return;
  textarea.dataset.crmExtAttached = "true";

  // useCapture: true garante que pegamos antes do React/MUI
  textarea.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter" && e.key !== "Tab") return;
    const value = textarea.value.trim();
    const match = value.match(SHORTCUT_PATTERN);
    if (!match) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const codigo = match[1].toUpperCase();
    await handleShortcut(textarea, codigo);
  }, true); // <-- true aqui é o fix
}

// ---- MutationObserver para detectar o textarea dinâmico do MUI ----
function init() {
  const observer = new MutationObserver(() => {
    const textareas = document.querySelectorAll(
      'textarea#grouped-demo, textarea[placeholder="Digite uma mensagem"]'
    );
    textareas.forEach((ta) => {
      // Ignora o textarea hidden (aria-hidden)
      if (!ta.hasAttribute("aria-hidden")) {
        attachListener(ta);
      }
    });
  });

  observer.observe(document.body, { childList: true, subtree: true });

  // Tenta já na carga inicial
  const existing = document.querySelector(
    'textarea#grouped-demo:not([aria-hidden])'
  );
  if (existing) attachListener(existing);
}

init();
