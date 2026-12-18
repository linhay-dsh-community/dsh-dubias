# Dubias 降智检测

这个插件提供 `dubias_detect` 原生工具。

## 用法

- 在输入框的命令列表选择带图标的「降智检测」（`/dubias`）。每次触发都会调用 SDK 的 `generateChallenges(3)` 生成三道不同题目，并把每道原始题目完整交给对应的并行子智能体。子智能体必须遵守 SDK 题目中的工具禁用、逐项选择和禁止规则。等待全部完成后按相同顺序使用动态的 `expected_count` 调用 `dubias_detect` 统一评分。SDK 允许题目明确允许的偶然重复，插件只校验有效数字总数与 `expected_count` 完全一致。也可以写成 `/dubias <补充说明>`，说明会附进发给智能体的测试指令。
- `mode: "score"` 分析一到三条已有回答。每条回答需要附上题目要求的整数数量 `expected_count`。
- 插件会先用 SDK 的数字解析器核对每条回答的有效数字数量。实际数量必须与 `expected_count` 完全一致，否则这次评分直接报错，不会把不匹配的样本交给 SDK。
- 结果会显示 `target_model`：当前模型测试由 Agent 传入本会话当前模型名，外部 API 检测则显示请求中的 `model`。
- `mode: "detect"` 对 OpenAI Responses、OpenAI Chat Completions、Anthropic Messages 或 Gemini 兼容接口发起一轮检测。需要填写 `base_url` 和 `model`，API 密钥从插件配置的凭据环境变量读取。

Dubias 首次使用时会从上游下载并缓存约 7.3 MB 的参考数据。SDK 0.3.0 起，三条完整回答的评分会对初排的前列候选再重排，并沿用配套校准。检测结果只覆盖公开参考库中的模型。实际模型不在库中时，也可能被排到最接近的候选，不能把排名或置信度当作身份证明。

上游项目和算法来自 [Ikaleio/dubias](https://github.com/Ikaleio/dubias)，遵循 MIT 许可证。
