---
name: agnes-media
description: Generate images or videos with Agnes AI. Text-to-image, image-to-image, multi-image collage, text-to-video, first/last-frame video, image/audio reference video. API key and 720P free-tier video defaults are preconfigured. Use when the user asks to 生图/画图/生成图片/生成视频/做个视频 or mentions Agnes.
whenToUse: 用户要求生成图片、生成视频、图生图、首尾帧视频、参考图/音频视频，或提到 Agnes 生图/生视频时使用。
---

# Agnes 生图 / 生视频

本地 Python 客户端，只用标准库，无需 pip install。`{{SCRIPTS}}` 已是脚本目录的绝对路径，直接复制命令执行即可（含中文路径，务必保留引号）。

Python 解释器用 `python`（Windows 上若不可用试 `py -3`）。输出 `--out` 给一个文件路径；不传则默认存到当前工作目录的 `out/<时间戳>`。

## 生图（默认 agnes-image-2.5-flash）
文生图：
```bash
python "{{SCRIPTS}}agnes_media.py" image "一只戴宇航头盔的猫，电影级写实" --size 1K --ratio 1:1 --out out/cat.png
```
图生图（在已有图上改，可重复 `--image` 传多张做合成）：
```bash
python "{{SCRIPTS}}agnes_media.py" image "改成赛博朋克风格" --image ref.png --out out/edit.png
```
- `--size`：1K/2K/3K/4K（默认 1K）；`--ratio`：1:1 3:4 4:3 16:9 9:16 2:3 3:2 21:9（默认 1:1）。
- `--model`：生图模型，可选 agnes-image-2.5-flash / 2.1-flash / 2.0-flash；不传则读插件页配置的默认模型。
- 加 `--base64` 用 b64_json 返回，不加则脚本自动把 URL 图片下载到 `--out`。

## 生视频（默认 agnes-video-2.5-flash / 720P 免费档）
文生视频（默认 `--wait` 会轮询直到完成并自动下载 mp4）：
```bash
python "{{SCRIPTS}}agnes_media.py" video "雨夜未来城市，霓虹倒影，电影运镜" --out out/city.mp4 --wait
```
首尾帧：
```bash
python "{{SCRIPTS}}agnes_media.py" video "人物转身走向窗边" --mode keyframe --first-frame a.png --last-frame b.png --out out/kf.mp4
```
图片/音频参考（参考模式）：
```bash
python "{{SCRIPTS}}agnes_media.py" video "参考画面风格动起来" --mode reference --image a.png --audio voice.mp3 --out out/ref.mp4
```
- `--seconds` 4-12（默认 5）；`--aspect-ratio` 默认 16:9；`--size` 2.5-flash 固定 720P。
- 1080P 按量计费档：加 `--model agnes-video-3.0-preview --size 1080P`（仅文生视频）。用户没提清晰度就走默认免费 720P，别擅自用付费档。
- 不想等：`--no-wait` 只提交任务，返回 JSON 里的 `video_id`。

## 查询 / 续传视频任务
`--no-wait` 提交后，或超时中断后，用 video_id 继续查并下载：
```bash
python "{{SCRIPTS}}agnes_media.py" video-query video_XXXX --model agnes-video-2.5-flash --out out/retry.mp4
```

## 说明
- API Key、默认生图模型、默认视频档位在 dsh-agnes-media 插件页填写，保存后自动同步到 `{{SCRIPTS}}config.json`，所有会话共用，不用让用户再提供。也可用环境变量 `AGNES_API_KEY` 临时覆盖。
- 用户要改默认模型/档位/Key，引导去插件设置页找 dsh-agnes-media，不要让用户手改 config.json（会被下次保存覆盖）。
- 命令把最终 JSON 结果打印到 stdout；图片/视频文件另存到 `--out`。执行完把产物路径告诉用户。
- 视频首次生成通常几十秒到几分钟；`--max-wait` 默认 3600 秒。超时不要以为任务取消，用 video-query 续查。
