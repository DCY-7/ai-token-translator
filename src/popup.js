const MODES = {
  dictionary: {
    placeholder: "输入单词或短语",
    emptyMessage: "请输入要查询的单词或短语。",
    loadingMessage: "正在查询...",
    messageType: "LOOKUP_TERM",
    payloadKey: "term"
  },
  zhToEn: {
    placeholder: "输入中文句子",
    emptyMessage: "请输入要翻译的中文。",
    loadingMessage: "正在翻译...",
    messageType: "ZH_TO_EN",
    payloadKey: "text"
  }
};

const PANEL_STATE_KEY = "popupPanelState";

let currentMode = "dictionary";

const form = document.querySelector("#lookup-form");
const input = document.querySelector("#lookup-input");
const button = document.querySelector("#lookup-button");
const statusElement = document.querySelector("#status");
const resultElement = document.querySelector("#result");
const modeTabs = Array.from(document.querySelectorAll(".mode-tab"));

document.querySelector("#open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

for (const tab of modeTabs) {
  tab.addEventListener("click", () => switchMode(tab.dataset.mode));
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const config = MODES[currentMode];
  const value = input.value.trim();
  if (!value) {
    showStatus(config.emptyMessage, true);
    input.focus();
    return;
  }

  setLoading(true);
  showStatus(config.loadingMessage);
  clearResult();

  try {
    const response = await sendPanelMessage(config, value);
    if (!response?.ok) {
      showStatus(response?.error || "请求失败。", true);
      return;
    }

    const modeAtSubmit = currentMode;
    if (modeAtSubmit === "dictionary") {
      renderEntry(response.entry);
      await savePanelState({
        mode: modeAtSubmit,
        inputValue: value,
        resultType: "dictionary",
        result: response.entry
      });
    } else {
      renderChineseEnglish(response.result);
      await savePanelState({
        mode: modeAtSubmit,
        inputValue: value,
        resultType: "zhToEn",
        result: response.result
      });
    }

    showStatus("");
  } catch (error) {
    showStatus(error?.message || String(error), true);
  } finally {
    setLoading(false);
  }
});

initPopup();

async function initPopup() {
  await restorePanelState();
  applyMode();
  input.focus();
}

function switchMode(mode) {
  if (!MODES[mode] || mode === currentMode) {
    return;
  }

  currentMode = mode;
  applyMode();
  input.value = "";
  showStatus("");
  clearResult();
  savePanelState({
    mode: currentMode,
    inputValue: "",
    resultType: "",
    result: null
  });
  input.focus();
}

function applyMode() {
  const config = MODES[currentMode];
  input.placeholder = config.placeholder;

  for (const tab of modeTabs) {
    tab.classList.toggle("active", tab.dataset.mode === currentMode);
  }
}

async function restorePanelState() {
  const stored = await chrome.storage.local.get(PANEL_STATE_KEY);
  const state = stored[PANEL_STATE_KEY];

  if (!state || !MODES[state.mode]) {
    return;
  }

  currentMode = state.mode;
  input.value = state.inputValue || "";

  if (state.resultType === "dictionary" && state.result) {
    renderEntry(state.result);
  }

  if (state.resultType === "zhToEn" && state.result) {
    renderChineseEnglish(state.result);
  }
}

async function savePanelState(state) {
  await chrome.storage.local.set({
    [PANEL_STATE_KEY]: {
      ...state,
      updatedAt: Date.now()
    }
  });
}

function sendPanelMessage(config, value) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { type: config.messageType, [config.payloadKey]: value },
      (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) {
          reject(new Error(runtimeError.message));
          return;
        }

        resolve(response);
      }
    );
  });
}

function renderEntry(entry) {
  clearResult();

  const title = document.createElement("div");
  title.className = "entry-title";
  const term = document.createElement("strong");
  term.textContent = entry.term || input.value.trim();
  title.appendChild(term);

  for (const meta of [
    ["音标", entry.pronunciation],
    ["词性", entry.type]
  ].filter(([, value]) => Boolean(value))) {
    const span = document.createElement("span");
    span.className = "entry-meta";
    span.textContent = `${meta[0]} ${meta[1]}`;
    title.appendChild(span);
  }

  resultElement.appendChild(title);
  appendListSection("释义", entry.definitions);
  appendListSection("常见用法", entry.usages);
  appendExamples(entry.examples);
  appendNote(entry.note);

  resultElement.hidden = false;
}

function renderChineseEnglish(result) {
  clearResult();

  resultElement.appendChild(createTextSection("中文", result.source || input.value.trim()));
  resultElement.appendChild(createTextSection("英文", result.translation, "primary-result"));
  appendListSection("其他表达", result.alternatives);
  appendNote(result.note);

  resultElement.hidden = false;
}

function appendListSection(title, items) {
  if (!Array.isArray(items) || items.length === 0) {
    return;
  }

  const section = createSection(title);
  const list = document.createElement("ul");

  for (const item of items) {
    const li = document.createElement("li");
    li.textContent = item;
    list.appendChild(li);
  }

  section.appendChild(list);
  resultElement.appendChild(section);
}

function appendExamples(examples) {
  if (!Array.isArray(examples) || examples.length === 0) {
    return;
  }

  const section = createSection("例句");
  const list = document.createElement("div");
  list.className = "example-list";

  for (const item of examples) {
    const example = document.createElement("div");
    example.className = "example";

    if (item.en) {
      const en = document.createElement("div");
      en.className = "en";
      en.textContent = item.en;
      example.appendChild(en);
    }

    if (item.zh) {
      const zh = document.createElement("div");
      zh.className = "zh";
      zh.textContent = item.zh;
      example.appendChild(zh);
    }

    list.appendChild(example);
  }

  section.appendChild(list);
  resultElement.appendChild(section);
}

function appendNote(noteText) {
  if (!noteText) {
    return;
  }

  const section = createSection("提示");
  const note = document.createElement("div");
  note.className = "note";
  note.textContent = noteText;
  section.appendChild(note);
  resultElement.appendChild(section);
}

function createTextSection(title, text, className = "") {
  const section = createSection(title);
  const content = document.createElement("div");
  content.className = className || "text-result";
  content.textContent = text || "";
  section.appendChild(content);
  return section;
}

function createSection(title) {
  const section = document.createElement("section");
  section.className = "result-section";
  const heading = document.createElement("h2");
  heading.textContent = title;
  section.appendChild(heading);
  return section;
}

function clearResult() {
  resultElement.hidden = true;
  resultElement.replaceChildren();
}

function showStatus(message, isError = false) {
  statusElement.textContent = message;
  statusElement.classList.toggle("error", isError);
}

function setLoading(isLoading) {
  button.disabled = isLoading;
  button.textContent = isLoading ? "…" : "↵";
}
