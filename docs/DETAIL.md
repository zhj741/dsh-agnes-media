# Agnes 生图 / 生视频

把 Agnes AI 的生图和生视频能力接入 DSH，所有会话自动可用。

## 它做了什么

- 注册一个名为 `agnes-media` 的 skill，每次会话的模型在用户要生图/生视频时会自动加载它，拿到准确的命令、已预置的 API Key、以及视频默认走 720P 免费档的规则。
- 随插件附带一个只用 Python 标准库的客户端 `scripts/agnes_media.py`，无需 pip install。

## 能力

**生图** `agnes-image-2.5-flash`
- 文生图、图生图（ `--image` 可重复做多图合成）
- 尺寸 1K–4K，比例 1:1 / 3:4 / 4:3 / 16:9 / 9:16 / 2:3 / 3:2 / 21:9
- URL 或 Base64 输出

**生视频**
- `agnes-video-2.5-flash`：文生视频、首尾帧、图片/音频参考，720P 免费档（默认）
- `agnes-video-3.0-preview`：文生视频，1080P 按量计费档（需显式指定）
- 提交后轮询下载，`--no-wait` 可用 `video-query <video_id>` 续查

## 配置

`scripts/config.json` 已预置 API Key 与默认档位（视频 2.5-flash / 720P）。也可用环境变量 `AGNES_API_KEY` 或命令行 `--api-key` 覆盖。改完保存即生效，不用动代码。

## 用法

装好后无需手动操作。在任意会话里说"帮我生张图 / 做个视频"即可，模型会按 skill 里的命令调用客户端并把产物路径交给你。

命令示例（skill 会自动替换真实脚本路径）：

```bash
python "…/scripts/agnes_media.py" image "一只戴宇航头盔的猫" --out out/cat.png
python "…/scripts/agnes_media.py" video "雨夜未来城市，霓虹倒影" --out out/city.mp4 --wait
```

## 文档

- 生图 https://wiki.agnes-ai.cn/zh-Hans/docs/agnes-image-25-flash
- 视频 2.5 https://wiki.agnes-ai.cn/zh-Hans/docs/agnes-video-25-flash
- 视频 3.0 https://wiki.agnes-ai.cn/zh-Hans/docs/agnes-video-30-preview
