# Agnes 生图 / 生视频

把 [Agnes AI](https://www.agnes-ai.cn/) 的生图与生视频能力接入 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/DeepSeek-Harness) 的插件。

安装后，所有会话会自动获得 `agnes-media` 技能：你说"帮我生张图""做个视频"时，模型会自动加载该技能并执行对应的 Python 客户端，把产物交给你。API Key、生图模型、视频档位都可以在插件设置页里填写和切换，全会话通用。

## 功能

- **全会话可用**：注册一个 `agnes-media` 技能，无需每轮提醒，模型按需自动调用。
- **生图**：文生图、图生图、多图合成；1K–4K 尺寸、多种画幅比例、URL 或 Base64 输出，可选 `agnes-image-2.5-flash / 2.1-flash / 2.0-flash` 模型。
- **生视频**：文生视频、首尾帧、图片/音频参考；720P 免费档（`agnes-video-2.5-flash`）与 1080P 按量档（`agnes-video-3.0-preview`）可选；提交后自动轮询并下载。
- **零依赖客户端**：随插件附带纯 Python 标准库实现的客户端，无需 `pip install`。
- **可视化配置**：在插件设置页填写 API Key、选择默认生图模型和视频档位，保存即生效。

## 安装

1. 在 DSH 的插件页安装本 bundle（源码目录或打包目录均可）。
2. 打开该插件的设置页，填写你的 Agnes API Key（`sk-` 开头），按需选择生图模型和视频档位。
3. 保存设置。配置会自动同步到脚本，所有会话立即生效。

也可通过命令行安装：在插件管理器里对本目录执行 `install_bundle`。

## 配置说明

在插件设置页可配置三项：

| 配置项 | 说明 | 可选值 |
| --- | --- | --- |
| API Key | Agnes 平台的密钥 | `sk-...` |
| 生图模型 | 默认生图模型 | `agnes-image-2.5-flash` / `agnes-image-2.1-flash` / `agnes-image-2.0-flash` |
| 视频档位 | 默认视频清晰度与模型 | `720P`（免费，`agnes-video-2.5-flash`）/ `1080P`（按量，`agnes-video-3.0-preview`） |

保存后配置写入 `scripts/config.json`，技能每次调用都会读取它。也可用环境变量 `AGNES_API_KEY` 或命令行 `--api-key` 临时覆盖密钥。

## 用法

装好并填好 API Key 后无需手动操作。在任意会话里说"帮我生张图 / 做个视频"即可，模型会按技能里的命令调用客户端并把产物路径交给你。

命令示例（技能会自动替换真实脚本路径）：

```bash
# 文生图
python "…/scripts/agnes_media.py" image "一只戴宇航头盔的猫" --out out/cat.png

# 图生图 / 多图合成
python "…/scripts/agnes_media.py" image "把这两张图合成一张" --image a.png --image b.png --out out/mix.png

# 文生视频（默认档位，自动轮询下载）
python "…/scripts/agnes_media.py" video "雨夜未来城市，霓虹倒影" --out out/city.mp4 --wait
```

## 目录结构

```text
dsh-agnes-media/
├── cordis.patch.yml              # 把插件插入 profile 插件行，skill: true
├── index.js                      # 导出 apply / Config
├── lib/
│   ├── skill.js                  # 注册技能 provider 与 systemPrompt 片段
│   └── config.js                 # 设置页配置 schema，并同步到脚本
├── skills/agnes-media/SKILL.md   # 技能正文（含客户端命令，{{SCRIPTS}} 占位符加载时替换）
├── scripts/
│   ├── agnes_media.py            # 纯标准库 Python 客户端
│   ├── quick.py                  # 快速调用脚本
│   └── config.json               # 运行时配置（由设置页自动生成）
├── locale/                       # 中英文显示文案
├── docs/DETAIL.md                # 插件详情页
└── icon.svg                      # 插件图标
```

## 参考文档

- [生图 API](https://www.agnes-ai.cn/zh-Hans/docs/agnes-image-25-flash)
- [视频 2.5 API](https://www.agnes-ai.cn/zh-Hans/docs/agnes-video-25-flash)
- [视频 3.0 Preview API](https://www.agnes-ai.cn/zh-Hans/docs/agnes-video-30-preview)

## 许可

MIT
