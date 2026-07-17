# 🔎 CRM Quick Product Lookup

Extensão de navegador (Chrome/Manifest V3) que intercepta atalhos digitados no chat de um **CRM privado** e preenche automaticamente a mensagem com os dados do produto (nome, descrição e preço), buscados em tempo real em uma planilha Google Sheets.

Criada para eliminar a necessidade do operador sair do chat, procurar o produto manualmente em outra aba e copiar/colar as informações — tudo é resolvido digitando um atalho e pressionando `Enter`.

---

## 📌 Visão Geral

O CRM utilizado pela equipe (`crm7.mercadophone.tech`) não possui integração nativa com o catálogo de produtos. Para agilizar o atendimento, esta extensão observa o campo de digitação do chat e, ao detectar um padrão de atalho (`//CODIGO`), substitui automaticamente o texto pela ficha formatada do produto correspondente — sem que o operador precise sair da conversa.

**Exemplo de uso:**

```
Operador digita:  //TEC1098
Pressiona Enter
Campo é preenchido com:

*Tela iPhone 11 Original*
Tela completa com touch, compatível com modelo A2111/A2223
💰 Valor: R$ 189,90
```

---

## 🏗️ Arquitetura

```
┌──────────────────────────┐        ┌────────────────────────────┐        ┌───────────────────────┐
│   Chat do CRM (React/MUI) │        │  Extensão (content script)  │  HTTP  │  Google Apps Script     │
│   textarea controlado      │ ◄────► │  content.js                  │ ─────► │  (Web App / backend)    │
│   crm7.mercadophone.tech   │        │  intercepta //CODIGO         │ ◄───── │  lê Google Sheets       │
└──────────────────────────┘        └────────────────────────────┘        └───────────────────────┘
```

A extensão não possui backend próprio: ela consome um **Google Apps Script publicado como Web App**, que atua como uma API simples sobre uma planilha Google Sheets contendo o catálogo de produtos (código, nome, descrição e preço).

---

## 🔄 Como Funciona (fluxo passo a passo)

1. **Injeção do script.** O `content.js` é injetado automaticamente pelo Chrome apenas nas páginas que casam com `https://crm7.mercadophone.tech/*`, conforme definido no `manifest.json`.

2. **Detecção do campo de chat.** Como o CRM é uma aplicação React com componentes MUI que são montados/desmontados dinamicamente, a extensão usa um `MutationObserver` observando `document.body` para detectar quando o `textarea` do chat (`#grouped-demo` ou `placeholder="Digite uma mensagem"`) aparece no DOM, ignorando instâncias ocultas (`aria-hidden`).

3. **Interceptação do atalho.** Um listener de `keydown` (registrado em fase de **captura**, `useCapture: true`) verifica, a cada `Enter` ou `Tab`, se o conteúdo do campo bate com o padrão `//CODIGO` (regex `^\/\/([A-Za-z0-9_-]+)$`). Se sim, o evento é interrompido (`preventDefault` + `stopImmediatePropagation`) antes que o CRM envie a mensagem crua para o chat.

4. **Busca do produto.** O código digitado é normalizado para maiúsculas e enviado como query string para o Apps Script:
   ```
   GET {APPS_SCRIPT_BASE}?codigo=CODIGO
   ```
   A resposta é tratada com um parse "duplo" (`JSON.parse` aninhado), pois o Apps Script pode retornar tanto um objeto JSON quanto uma string JSON escapada, dependendo da implementação do endpoint.

5. **Tratamento de erros.** Se o produto não for encontrado (`nome === "Erro"` ou `"Não encontrado"`) ou a requisição falhar, o campo é limpo automaticamente e um toast de erro é exibido — evitando que o operador envie um atalho quebrado para o cliente.

6. **Preenchimento controlado do input.** Como o campo é um `textarea` controlado pelo React, não basta setar `.value` diretamente (o React reverteria a mudança). A função `setNativeValue()` usa o *setter* nativo do protótipo `HTMLTextAreaElement` e dispara os eventos `input`/`change` manualmente, garantindo que o estado interno do React seja atualizado corretamente.

7. **Feedback visual.** Um sistema de *toast* (`showToast`) exibe notificações não-intrusivas de carregamento, sucesso ou erro, estilizadas via `overlay.css`.

---

## 🧩 Principais Componentes

| Função | Responsabilidade |
|---|---|
| `init()` | Inicializa o `MutationObserver` e tenta anexar o listener já na carga da página |
| `attachListener(textarea)` | Registra o listener de `keydown` no campo de chat, evitando duplicação via `dataset.crmExtAttached` |
| `handleShortcut(textarea, codigo)` | Orquestra o fluxo: mostra toast de loading → busca produto → formata → preenche → mostra resultado |
| `fetchProduct(codigo)` | Faz a chamada HTTP ao Apps Script e trata as variações de formato de resposta |
| `formatMessage(data)` | Formata a ficha do produto em texto, incluindo preço convertido para `R$` (`pt-BR`) |
| `setNativeValue(element, value)` | Contorna o *controlled input* do React/MUI para injetar texto de forma "nativa" |
| `showToast(message, type)` | Exibe notificações temporárias de status (`info`, `success`, `error`) |

---

## 📁 Estrutura do Projeto

```
crm-quick-product-lookup/
├── manifest.json      # Configuração da extensão (Manifest V3)
├── content.js         # Script principal injetado no CRM
├── overlay.css         # Estilos do toast de feedback
├── popup.html          # Popup exibido ao clicar no ícone da extensão
└── icon.png            # Ícone da extensão (16/48/128px)
```

---

## ⚙️ Configuração e Instalação

### Backend (Google Apps Script)
1. A planilha Google Sheets deve conter, no mínimo, as colunas: **código**, **nome**, **descrição** e **preço**.
2. Um script do Apps Script deve ser publicado como **Web App** (`doGet`), aceitando o parâmetro `codigo` via query string e retornando um JSON no formato:
   ```json
   { "nome": "...", "descricao": "...", "preco": "189.90" }
   ```
3. A URL publicada deve ser atribuída à constante `APPS_SCRIPT_BASE` em `content.js`.

### Instalação da extensão (modo desenvolvedor)
1. Acesse `chrome://extensions` no navegador.
2. Ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta do projeto.
4. Acesse `https://crm7.mercadophone.tech/` — a extensão será injetada automaticamente.

---

## 🔐 Considerações Técnicas e de Segurança

- **`permissions: []`** — a extensão não solicita nenhuma permissão sensível do navegador (armazenamento, cookies, abas, etc.), apenas `host_permissions` restritas ao domínio do CRM e ao Apps Script.
- **Escopo restrito.** O `content_scripts.matches` limita a injeção apenas ao domínio do CRM privado, não rodando em nenhum outro site.
- **`run_at: document_idle`** garante que o script só roda depois que a página principal já carregou, reduzindo conflitos com o carregamento inicial do React.
- **Uso de captura de evento (`useCapture: true`)** é proposital: garante que o atalho seja interceptado *antes* que o próprio React/MUI processe o `Enter` e envie a mensagem crua ao CRM.
- Nenhum dado do CRM (conversas, clientes, etc.) é lido, armazenado ou enviado a terceiros — a extensão **apenas escreve** no campo de texto e faz uma leitura pontual à planilha de produtos.

---
