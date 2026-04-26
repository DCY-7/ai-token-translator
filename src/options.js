const LEGACY_SYSTEM_PROMPT =
  "You are a precise translation engine. Translate the user's text into the target language. Preserve meaning, formatting, links, code, names, and numbers. Return only the translation. Do not include explanations, alternatives, markdown fences, or hidden reasoning. Never output <think> tags.";

const DEFAULT_SETTINGS = {
  apiBaseUrl: "https://api.minimaxi.com/v1",
  apiKey: "",
  model: "MiniMax-M2.7-highspeed",
  translationMode: "study",
  targetLanguage: "简体中文",
  systemPrompt:
    "You are an English learning translation assistant. Translate accurately and help a Chinese learner notice useful vocabulary, phrases, and sentence patterns. Do not include hidden reasoning. Never output <think> tags."
};

const form = document.querySelector("#settings-form");
const statusElement = document.querySelector("#status");

loadSettings();

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const settings = Object.fromEntries(new FormData(form).entries());
  await chrome.storage.local.set(settings);
  showStatus("已保存");
});

async function loadSettings() {
  const settings = {
    ...DEFAULT_SETTINGS,
    ...migrateSettings(await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS)))
  };

  for (const [key, value] of Object.entries(settings)) {
    const field = form.elements.namedItem(key);
    if (field) {
      field.value = value;
    }
  }
}

function migrateSettings(settings) {
  const migrated = { ...settings };

  if (migrated.systemPrompt === LEGACY_SYSTEM_PROMPT) {
    migrated.systemPrompt = DEFAULT_SETTINGS.systemPrompt;
  }

  return migrated;
}

function showStatus(message) {
  statusElement.textContent = message;
  window.setTimeout(() => {
    statusElement.textContent = "";
  }, 1800);
}
