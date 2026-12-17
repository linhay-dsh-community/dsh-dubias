# Dubias 降智检测

这个插件提供 `dubias_detect` 原生工具。

## 用法

- `mode: "score"` 分析一到三条已有回答。每条回答需要附上题目要求的整数数量 `expected_count`。
- `mode: "detect"` 对 OpenAI Responses、OpenAI Chat Completions、Anthropic Messages 或 Gemini 兼容接口发起一轮检测。需要填写 `base_url` 和 `model`，API 密钥从插件配置的凭据环境变量读取。

Dubias 首次使用时会从上游下载并缓存约 3.6 MB 的参考数据。检测结果只覆盖公开参考库中的模型。实际模型不在库中时，也可能被排到最接近的候选，不能把排名或置信度当作身份证明。

上游项目和算法来自 [Ikaleio/dubias](https://github.com/Ikaleio/dubias)，遵循 MIT 许可证。
