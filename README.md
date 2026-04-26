# 英语学习型翻译

一个浏览器插件，用你已经购买的 MiniMax AI Token Plan 来翻译网页选中文本、展示原文对照，并顺手辅助英语学习。

当前版本实现“选中文本翻译”。默认展示译文、重点表达、句型和学习提示；也可以在设置里切换为只显示译文的快速翻译模式。

插件会自动清理部分推理模型可能返回的 `<think>...</think>` 内容，右下角只展示最终译文。

点击浏览器插件按钮可以打开工具面板。面板支持“查词”和“中译英”两种模式；下方结果区一次只显示当前模式的结果。

## 支持的接口形态

MiniMax 文档说明 `MiniMax-M2.7` 兼容 OpenAI 接口协议。本插件默认按 OpenAI 兼容的 Chat Completions 接口调用：

```text
POST {API Base URL}/v1/chat/completions
Authorization: Bearer {API Key}
```

默认配置：

```text
API Base URL: https://api.minimaxi.com/v1
Model: MiniMax-M2.7-highspeed
Selected Text Translation Mode: 英语学习型翻译
```

如果后续要换成别的供应商，只需要改 `src/background.js` 里的 `DEFAULT_SETTINGS`、`translateText` 请求体和返回解析。

## 安装调试

1. 打开 Chrome 或 Edge 的扩展管理页。
2. 开启“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本目录：`/Users/dcy/MyFiles/Projects/ai-token-translator`。
5. 点击插件图标，打开设置。
6. 填写 `API Base URL`、`API Key`、`Model`、目标语言后保存。
7. 在任意网页选中文本，点击浮出的“译”按钮。
8. 点击浏览器插件按钮，可手动输入单词或短语查词典，也可以切换到“中译英”翻译中文。

配置保存在浏览器本机的 `chrome.storage.local` 中，不会通过浏览器账号同步。

设置页分为三组：连接配置、选中文本翻译、插件面板。插件面板里的“查词”和“中译英”会复用连接配置和模型档位，不受“选中文本翻译模式”影响。

每次在扩展管理页点击“重新加载”后，已经打开的网页里会残留旧版 content script。请刷新目标网页后再测试翻译，否则浏览器可能提示 `Extension context invalidated`。

## MiniMax 配置

MiniMax 国内站 Token Plan 常用配置：

```text
API Base URL: https://api.minimaxi.com/v1
Model: MiniMax-M2.7-highspeed
```

如果你使用国际站，请根据 MiniMax 文档把 Base URL 换成对应域名。

插件会自动把 `/v1` 补成 `/v1/chat/completions`。

参考文档：https://platform.minimaxi.com/docs/guides/text-ai-coding-tools

## 下一步建议

- 增加右键菜单翻译。
- 增加快捷键翻译。
- 增加生词和短语收藏。
- 增加查词缓存，重复查询时先读本地结果。
- 支持整页分段翻译和本地缓存。
