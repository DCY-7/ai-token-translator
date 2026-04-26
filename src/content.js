const MAX_SELECTION_LENGTH = 6000;

let translateButton = null;
let panel = null;
let lastSelectionText = "";

document.addEventListener("mouseup", () => {
  window.setTimeout(handleSelectionChange, 0);
});

document.addEventListener("keyup", (event) => {
  if (event.key === "Escape") {
    removeButton();
    removePanel();
    return;
  }

  handleSelectionChange();
});

document.addEventListener("scroll", removeButton, true);

function handleSelectionChange() {
  const selection = window.getSelection();
  const text = selection?.toString().trim() || "";

  if (!text) {
    removeButton();
    return;
  }

  lastSelectionText = text;
  if (selection.rangeCount === 0) {
    removeButton();
    return;
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  if (!rect || (rect.width === 0 && rect.height === 0)) {
    removeButton();
    return;
  }

  showButton(rect);
}

function showButton(rect) {
  if (!translateButton) {
    translateButton = document.createElement("button");
    translateButton.className = "aitp-translate-button";
    translateButton.type = "button";
    translateButton.textContent = "译";
    translateButton.title = "Translate selected text";
    translateButton.addEventListener("mousedown", (event) => event.preventDefault());
    translateButton.addEventListener("click", translateSelection);
    document.documentElement.appendChild(translateButton);
  }

  const top = Math.max(8, rect.top + window.scrollY - 38);
  const left = Math.min(
    window.scrollX + document.documentElement.clientWidth - 48,
    Math.max(8, rect.left + window.scrollX)
  );

  translateButton.style.top = `${top}px`;
  translateButton.style.left = `${left}px`;
}

async function translateSelection(event) {
  event.preventDefault();
  event.stopPropagation();

  const text = lastSelectionText.trim();
  if (!text) {
    return;
  }

  removeButton();
  showPanel("正在翻译...", { loading: true });

  if (text.length > MAX_SELECTION_LENGTH) {
    showPanel(`选中文本太长了，请先控制在 ${MAX_SELECTION_LENGTH} 个字符以内。`, {
      error: true
    });
    return;
  }

  try {
    const response = await sendTranslationMessage(text);

    if (!response?.ok) {
      showPanel(response?.error || "翻译失败。", { error: true });
      return;
    }

    showPanel(response.translation);
  } catch (error) {
    showPanel(toReadableError(error), { error: true });
  }
}

function sendTranslationMessage(text) {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type: "TRANSLATE_SELECTION", text }, (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) {
          reject(new Error(runtimeError.message));
          return;
        }

        resolve(response);
      });
    } catch (error) {
      reject(error);
    }
  });
}

function toReadableError(error) {
  const message = error?.message || String(error);

  if (message.includes("Extension context invalidated")) {
    return "插件刚刚重新加载过，请刷新当前网页后再试。";
  }

  if (message.includes("Receiving end does not exist")) {
    return "插件后台脚本暂时不可用，请重新加载插件并刷新当前网页。";
  }

  return message;
}

function showPanel(content, state = {}) {
  if (!panel) {
    panel = document.createElement("section");
    panel.className = "aitp-panel";
    panel.setAttribute("role", "dialog");
    panel.innerHTML = `
      <header class="aitp-panel-header">
        <span>英语学习型翻译</span>
        <button class="aitp-close-button" type="button" title="关闭" aria-label="关闭">×</button>
      </header>
      <div class="aitp-panel-body"></div>
    `;
    panel.querySelector(".aitp-close-button").addEventListener("click", removePanel);
    document.documentElement.appendChild(panel);
  }

  panel.classList.toggle("aitp-panel-loading", Boolean(state.loading));
  panel.classList.toggle("aitp-panel-error", Boolean(state.error));

  const body = panel.querySelector(".aitp-panel-body");
  body.replaceChildren();

  if (typeof content === "object" && content !== null) {
    renderTranslationResult(body, content);
    return;
  }

  body.textContent = content;
}

function renderTranslationResult(container, result) {
  if (result.sourceText) {
    container.appendChild(createSection("原文", result.sourceText, "aitp-source-text"));
  }

  const translationSection = createSection("译文", result.translation, "aitp-translation-text");
  container.appendChild(translationSection);

  if (result.mode !== "study") {
    return;
  }

  if (Array.isArray(result.keyPhrases) && result.keyPhrases.length > 0) {
    const section = document.createElement("section");
    section.className = "aitp-result-section";
    section.appendChild(createSectionTitle("重点表达"));

    const list = document.createElement("dl");
    list.className = "aitp-phrase-list";

    for (const phrase of result.keyPhrases) {
      const term = document.createElement("dt");
      term.textContent = phrase.text || "表达";
      const description = document.createElement("dd");
      description.textContent = phrase.meaning || "";
      list.append(term, description);
    }

    section.appendChild(list);
    container.appendChild(section);
  }

  if (result.sentencePattern) {
    container.appendChild(createSection("句型", result.sentencePattern));
  }

  if (result.note) {
    container.appendChild(createSection("提示", result.note));
  }
}

function createSection(title, text, textClass = "") {
  const section = document.createElement("section");
  section.className = "aitp-result-section";
  section.appendChild(createSectionTitle(title));

  const paragraph = document.createElement("p");
  paragraph.className = textClass;
  paragraph.textContent = text || "";
  section.appendChild(paragraph);

  return section;
}

function createSectionTitle(title) {
  const heading = document.createElement("h2");
  heading.textContent = title;
  return heading;
}

function removeButton() {
  translateButton?.remove();
  translateButton = null;
}

function removePanel() {
  panel?.remove();
  panel = null;
}
