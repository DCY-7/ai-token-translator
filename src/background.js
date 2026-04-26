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

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const migrated = migrateSettings(stored);
  await chrome.storage.local.set({ ...DEFAULT_SETTINGS, ...compact(migrated) });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "TRANSLATE_SELECTION") {
    translateText(message.text)
      .then((translation) => sendResponse({ ok: true, translation }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true;
  }

  if (message?.type === "LOOKUP_TERM") {
    lookupTerm(message.term)
      .then((entry) => sendResponse({ ok: true, entry }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true;
  }

  if (message?.type === "ZH_TO_EN") {
    translateChineseToEnglish(message.text)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true;
  }

  return false;
});

async function translateText(text) {
  const cleanText = String(text || "").trim();
  if (!cleanText) {
    throw new Error("没有可翻译的文本。");
  }

  const settings = {
    ...DEFAULT_SETTINGS,
    ...migrateSettings(await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS)))
  };

  validateSettings(settings);

  const response = await fetch(toChatCompletionsUrl(settings.apiBaseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.2,
      reasoning_split: true,
      messages: [
        {
          role: "system",
          content: [
            settings.systemPrompt,
            "Important: output only valid JSON.",
            "Do not reveal reasoning or analysis.",
            "Do not output <think>, </think>, or any content inside thinking tags.",
            getModeInstruction(settings.translationMode)
          ].join("\n")
        },
        {
          role: "user",
          content: `Target language: ${settings.targetLanguage}\n\nText:\n${cleanText}`
        }
      ]
    })
  });

  const payload = await readJson(response);

  if (!response.ok) {
    const detail = payload?.error?.message || payload?.message || response.statusText;
    throw new Error(`翻译请求失败 (${response.status}): ${detail}`);
  }

  const result = parseTranslationResult(
    payload?.choices?.[0]?.message?.content,
    settings.translationMode
  );
  if (!result.translation) {
    throw new Error("接口没有返回可用的翻译结果。");
  }

  return {
    ...result,
    sourceText: cleanText
  };
}

async function lookupTerm(term) {
  const cleanTerm = String(term || "").trim();
  if (!cleanTerm) {
    throw new Error("请输入要查询的单词或短语。");
  }

  if (cleanTerm.length > 120) {
    throw new Error("查询内容太长了，请输入单词或短语。");
  }

  const settings = {
    ...DEFAULT_SETTINGS,
    ...migrateSettings(await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS)))
  };

  validateSettings(settings);

  const response = await fetch(toChatCompletionsUrl(settings.apiBaseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.2,
      reasoning_split: true,
      messages: [
        {
          role: "system",
          content: [
            "You are a concise English-Chinese dictionary for Chinese English learners.",
            "Explain English words and phrases accurately in Simplified Chinese.",
            "Important: output only valid JSON.",
            "Do not reveal reasoning or analysis.",
            "Do not output <think>, </think>, or any content inside thinking tags.",
            "Return this exact JSON shape:",
            '{"term":"queried term","pronunciation":"optional pronunciation","type":"word or phrase type","definitions":["Chinese definition"],"usages":["common collocation or pattern"],"examples":[{"en":"short English example","zh":"Chinese translation"}],"note":"one short learning note in Chinese"}',
            "Keep definitions to 1-3 items, usages to 2-4 items, examples to 1-2 items."
          ].join("\n")
        },
        {
          role: "user",
          content: `Look up this word or phrase:\n${cleanTerm}`
        }
      ]
    })
  });

  const payload = await readJson(response);

  if (!response.ok) {
    const detail = payload?.error?.message || payload?.message || response.statusText;
    throw new Error(`查词请求失败 (${response.status}): ${detail}`);
  }

  const entry = parseDictionaryEntry(payload?.choices?.[0]?.message?.content, cleanTerm);
  if (!entry.term && entry.definitions.length === 0) {
    throw new Error("接口没有返回可用的词典结果。");
  }

  return entry;
}

async function translateChineseToEnglish(text) {
  const cleanText = String(text || "").trim();
  if (!cleanText) {
    throw new Error("请输入要翻译的中文。");
  }

  if (cleanText.length > 1000) {
    throw new Error("输入内容太长了，请控制在 1000 个字符以内。");
  }

  const settings = {
    ...DEFAULT_SETTINGS,
    ...migrateSettings(await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS)))
  };

  validateSettings(settings);

  const response = await fetch(toChatCompletionsUrl(settings.apiBaseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.2,
      reasoning_split: true,
      messages: [
        {
          role: "system",
          content: [
            "You are a concise Chinese-to-English writing assistant.",
            "Translate Chinese into natural English for everyday reading and writing.",
            "Important: output only valid JSON.",
            "Do not reveal reasoning or analysis.",
            "Do not output <think>, </think>, or any content inside thinking tags.",
            "Return this exact JSON shape:",
            '{"source":"Chinese source text","translation":"natural English translation","alternatives":["optional alternative English expression"],"note":"one short Chinese note about wording or tone"}',
            "Keep alternatives to 0-2 items. Keep note short."
          ].join("\n")
        },
        {
          role: "user",
          content: `Translate this Chinese into English:\n${cleanText}`
        }
      ]
    })
  });

  const payload = await readJson(response);

  if (!response.ok) {
    const detail = payload?.error?.message || payload?.message || response.statusText;
    throw new Error(`中译英请求失败 (${response.status}): ${detail}`);
  }

  const result = parseChineseEnglishResult(payload?.choices?.[0]?.message?.content, cleanText);
  if (!result.translation) {
    throw new Error("接口没有返回可用的中译英结果。");
  }

  return result;
}

function getModeInstruction(mode) {
  if (mode === "fast") {
    return [
      "Return this exact JSON shape:",
      '{"mode":"fast","translation":"translated text"}',
      "The translation must be natural, concise, and faithful."
    ].join("\n");
  }

  return [
    "Return this exact JSON shape:",
    '{"mode":"study","translation":"translated text","keyPhrases":[{"text":"English phrase","meaning":"Chinese meaning"}],"sentencePattern":"one useful sentence pattern in Chinese","note":"one short learning note in Chinese"}',
    "Keep keyPhrases to 2-4 items.",
    "Keep sentencePattern and note short.",
    "If the selected text is already Chinese, explain the corresponding English expression or rewrite it into natural English learning points."
  ].join("\n");
}

function parseTranslationResult(content, mode) {
  const cleaned = cleanModelContent(content);
  const parsed = parseJsonObject(cleaned);

  if (parsed && typeof parsed === "object") {
    return normalizeResult(parsed, mode);
  }

  return {
    mode,
    sourceText: "",
    translation: cleaned,
    keyPhrases: [],
    sentencePattern: "",
    note: ""
  };
}

function normalizeResult(result, mode) {
  const keyPhrases = Array.isArray(result.keyPhrases)
    ? result.keyPhrases
        .map((item) => ({
          text: String(item?.text || "").trim(),
          meaning: String(item?.meaning || "").trim()
        }))
        .filter((item) => item.text || item.meaning)
        .slice(0, 4)
    : [];

  return {
    mode: result.mode === "fast" || result.mode === "study" ? result.mode : mode,
    sourceText: String(result.sourceText || "").trim(),
    translation: String(result.translation || "").trim(),
    keyPhrases,
    sentencePattern: String(result.sentencePattern || "").trim(),
    note: String(result.note || "").trim()
  };
}

function parseDictionaryEntry(content, fallbackTerm) {
  const cleaned = cleanModelContent(content);
  const parsed = parseJsonObject(cleaned);

  if (!parsed || typeof parsed !== "object") {
    return {
      term: fallbackTerm,
      pronunciation: "",
      type: "",
      definitions: [cleaned].filter(Boolean),
      usages: [],
      examples: [],
      note: ""
    };
  }

  return {
    term: String(parsed.term || fallbackTerm).trim(),
    pronunciation: String(parsed.pronunciation || "").trim(),
    type: String(parsed.type || "").trim(),
    definitions: toStringList(parsed.definitions).slice(0, 3),
    usages: toStringList(parsed.usages).slice(0, 4),
    examples: Array.isArray(parsed.examples)
      ? parsed.examples
          .map((item) => ({
            en: String(item?.en || "").trim(),
            zh: String(item?.zh || "").trim()
          }))
          .filter((item) => item.en || item.zh)
          .slice(0, 2)
      : [],
    note: String(parsed.note || "").trim()
  };
}

function parseChineseEnglishResult(content, fallbackSource) {
  const cleaned = cleanModelContent(content);
  const parsed = parseJsonObject(cleaned);

  if (!parsed || typeof parsed !== "object") {
    return {
      source: fallbackSource,
      translation: cleaned,
      alternatives: [],
      note: ""
    };
  }

  return {
    source: String(parsed.source || fallbackSource).trim(),
    translation: String(parsed.translation || "").trim(),
    alternatives: toStringList(parsed.alternatives).slice(0, 2),
    note: String(parsed.note || "").trim()
  };
}

function toStringList(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => String(item || "").trim()).filter(Boolean);
}

function parseJsonObject(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) {
      return null;
    }

    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function cleanModelContent(content) {
  return String(content || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<\/?think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .replace(/```/g, "")
    .trim();
}

function validateSettings(settings) {
  if (!settings.apiBaseUrl) {
    throw new Error("请先在插件设置中填写 API Base URL。");
  }
  if (!settings.apiKey) {
    throw new Error("请先在插件设置中填写 API Key。");
  }
  if (!settings.model) {
    throw new Error("请先在插件设置中填写 Model。");
  }
}

function migrateSettings(settings) {
  const migrated = { ...settings };

  if (migrated.systemPrompt === LEGACY_SYSTEM_PROMPT) {
    migrated.systemPrompt = DEFAULT_SETTINGS.systemPrompt;
  }

  return migrated;
}

function toChatCompletionsUrl(apiBaseUrl) {
  const trimmed = apiBaseUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) {
    return trimmed;
  }
  if (trimmed.endsWith("/v1")) {
    return `${trimmed}/chat/completions`;
  }
  return `${trimmed}/v1/chat/completions`;
}

async function readJson(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`接口返回了非 JSON 内容: ${text.slice(0, 120)}`);
  }
}

function compact(object) {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined && value !== null)
  );
}
