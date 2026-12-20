#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
agnes_media.py — Agnes AI 生图 / 生视频统一客户端（仅标准库，无需 pip install）

覆盖能力
  生图 agnes-image-2.5-flash : 文生图 / 图生图 / 多图合成，URL 或 Base64 输出
  生视频 agnes-video-2.5-flash: 文生视频 / 首尾帧 / 图片参考 / 音频参考（720P，免费）
  生视频 agnes-video-3.0-preview: 文生视频（1080P，按量计费）

文档
  生图     https://wiki.agnes-ai.cn/zh-Hans/docs/agnes-image-25-flash
  视频2.5  https://wiki.agnes-ai.cn/zh-Hans/docs/agnes-video-25-flash
  视频3.0  https://wiki.agnes-ai.cn/zh-Hans/docs/agnes-video-30-preview

用法示例
  python agnes_media.py image "一只戴宇航头盔的猫，电影级写实" --size 1K --ratio 1:1 --out out/cat.png
  python agnes_media.py image "把物体改成赛博朋克风格" --image ref.png --out out/edit.png
  python agnes_media.py video "雨夜未来城市，霓虹倒影，电影运镜" --out out/city.mp4 --wait
  python agnes_media.py video "人物转身走向窗边" --mode keyframe --first-frame a.png --last-frame b.png --out out/kf.mp4
  python agnes_media.py video-query video_XXXX --model agnes-video-2.5-flash --out out/retry.mp4
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

API_BASE = "https://api.agnes-ai.cn"
# 默认 key；可用环境变量 AGNES_API_KEY 或 --api-key 覆盖
DEFAULT_API_KEY = "sk-mNvqbgWMqw9Ops8mw8FziUB7fMUZwDViKlJEcrkYXisnNKJI"

IMAGE_MODEL = "agnes-image-2.5-flash"
VIDEO_MODEL_25 = "agnes-video-2.5-flash"
VIDEO_MODEL_30 = "agnes-video-3.0-preview"
VIDEO_MODELS = [VIDEO_MODEL_25, VIDEO_MODEL_30]

CONFIG_PATH = Path(__file__).with_name("config.json")


def load_config() -> dict[str, Any]:
    """读取同目录 config.json；不存在或损坏时回退到内置默认值。"""
    if CONFIG_PATH.is_file():
        try:
            return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            return {}
    return {}


CFG = load_config()
CFG_IMAGE = CFG.get("image", {})
CFG_VIDEO = CFG.get("video", {})


def resolve_api_key(override: str | None = None) -> str:
    """优先级：显式传参 > 环境变量 > config.json > 内置默认。"""
    if override:
        return override
    return os.environ.get("AGNES_API_KEY") or CFG.get("api_key") or DEFAULT_API_KEY


# --------------------------------------------------------------------------- #
# 内部工具
# --------------------------------------------------------------------------- #
def _log(msg: str) -> None:
    print(f"[agnes] {msg}", flush=True)


def _data_uri(path: str) -> str:
    """本地文件 -> data URI（生图图生图确认支持；视频 media 亦按此格式尽量兼容）。"""
    p = Path(path).expanduser()
    if not p.is_file():
        raise FileNotFoundError(f"找不到文件: {p}")
    mime = mimetypes.guess_type(p.name)[0] or "application/octet-stream"
    b64 = base64.b64encode(p.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _as_media(value: str) -> str:
    """本地路径转 data URI；http(s)/data URI 原样透传。"""
    if value.startswith(("http://", "https://", "data:")):
        return value
    return _data_uri(value)


def _request(method: str, url: str, api_key: str,
             payload: dict[str, Any] | None = None, timeout: int = 180) -> dict[str, Any]:
    headers = {"Authorization": f"Bearer {api_key}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        raise RuntimeError(f"HTTP {exc.code}: {body}") from exc
    except (socket.timeout, TimeoutError) as exc:
        raise RuntimeError(f"请求超时: {exc}") from exc


def _download(url: str, out: str) -> str:
    path = Path(out).expanduser()
    path.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "agnes-media-client/1.0"})
    with urllib.request.urlopen(req, timeout=300) as resp, open(path, "wb") as fh:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            fh.write(chunk)
    return str(path)


def _save_item(item: dict[str, Any], out: str) -> str:
    """把返回里的 b64_json 或 url 落盘。"""
    if item.get("b64_json"):
        path = Path(out).expanduser()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(base64.b64decode(item["b64_json"]))
        return str(path)
    if item.get("url"):
        return _download(item["url"], out)
    raise RuntimeError("响应中既没有 url 也没有 b64_json")


# --------------------------------------------------------------------------- #
# 生图
# --------------------------------------------------------------------------- #
def generate_image(
    prompt: str,
    *,
    api_key: str,
    model: str | None = None,
    size: str = "1K",
    ratio: str | None = None,
    images: list[str] | None = None,
    return_base64: bool = False,
    out: str | None = None,
    timeout: int = 300,
) -> dict[str, Any]:
    """
    文生图 / 图生图 / 多图合成。
      size  : 1K / 2K / 3K / 4K
      ratio : 1:1 3:4 4:3 16:9 9:16 2:3 3:2 21:9
      images: 输入图 URL 或本地路径；传 1 张=图生图，多张=多图合成
      return_base64: True 时用 b64_json 返回
    """
    model = model or CFG_IMAGE.get("model") or IMAGE_MODEL
    extra: dict[str, Any] = {}
    if images:
        extra["image"] = [_as_media(i) for i in images]
    extra["response_format"] = "b64_json" if return_base64 else "url"

    payload: dict[str, Any] = {
        "model": model,
        "prompt": prompt,
        "size": size,
        "extra_body": extra,
    }
    if ratio:
        payload["ratio"] = ratio
    if return_base64:
        payload["return_base64"] = True

    _log(f"生图 model={model} size={size} ratio={ratio or 'default'} "
         f"mode={'多图合成' if images and len(images) > 1 else ('图生图' if images else '文生图')}")
    result = _request("POST", f"{API_BASE}/v1/images/generations", api_key, payload, timeout)
    if out:
        item = (result.get("data") or [None])[0]
        if not item:
            raise RuntimeError(f"响应无 data: {result}")
        saved = _save_item(item, out)
        _log(f"图片已保存: {saved}")
    return result


# --------------------------------------------------------------------------- #
# 生视频
# --------------------------------------------------------------------------- #
def create_video(
    prompt: str,
    *,
    api_key: str,
    model: str = VIDEO_MODEL_25,
    mode: str = "text",
    seconds: str = "5",
    size: str | None = None,
    aspect_ratio: str = "16:9",
    first_frame: str | None = None,
    last_frame: str | None = None,
    images: list[str] | None = None,
    audios: list[str] | None = None,
    seed: int | None = None,
    timeout: int = 180,
) -> dict[str, Any]:
    """创建异步视频任务，返回含 video_id 的响应。"""
    # Flash 固定 720P；3.0 默认 1080P
    if size is None:
        size = "720P" if model == VIDEO_MODEL_25 else "1080P"
    if model == VIDEO_MODEL_25 and size != "720P":
        raise ValueError("agnes-video-2.5-flash 仅支持 size=720P")

    payload: dict[str, Any] = {
        "model": model,
        "prompt": prompt,
        "mode": mode,
        "seconds": str(seconds),
        "size": size,
        "aspect_ratio": aspect_ratio,
    }
    if mode == "keyframe":
        if not (first_frame or last_frame):
            raise ValueError("keyframe 模式至少提供 first_frame 或 last_frame")
        if first_frame:
            payload["first_frame"] = _as_media(first_frame)
        if last_frame:
            payload["last_frame"] = _as_media(last_frame)
    elif mode == "reference":
        if not (images or audios):
            raise ValueError("reference 模式至少提供 images 或 audios")
        if images:
            if model == VIDEO_MODEL_25 and len(images) > 5:
                raise ValueError("2.5-flash 参考图片最多 5 张")
            payload["images"] = [_as_media(i) for i in images]
        if audios:
            if model == VIDEO_MODEL_25 and len(audios) > 3:
                raise ValueError("2.5-flash 参考音频最多 3 段")
            payload["audios"] = [_as_media(a) for a in audios]
    elif mode != "text":
        raise ValueError("mode 只能是 text / keyframe / reference")

    if seed is not None:
        payload["seed"] = seed

    _log(f"创建视频任务 model={model} mode={mode} size={size} seconds={seconds}")
    return _request("POST", f"{API_BASE}/v1/videos", api_key, payload, timeout)


def query_video(video_id: str, *, api_key: str,
                model: str = VIDEO_MODEL_25, timeout: int = 180) -> dict[str, Any]:
    """查询任务（查询地址不含 /v1，必须带 model_name）。"""
    qs = urllib.parse.urlencode({"video_id": video_id, "model_name": model})
    return _request("GET", f"{API_BASE}/agnesapi?{qs}", api_key, None, timeout)


def generate_video(
    prompt: str,
    *,
    api_key: str,
    model: str = VIDEO_MODEL_25,
    out: str | None = None,
    wait: bool = True,
    poll_interval: int = 5,
    max_wait: int = 3600,
    request_timeout: int = 180,
    **create_kwargs: Any,
) -> dict[str, Any]:
    """创建 + 轮询 + 下载一条龙。wait=False 时只返回创建响应。"""
    task = create_video(prompt, api_key=api_key, model=model,
                        timeout=request_timeout, **create_kwargs)
    video_id = task.get("video_id")
    _log(f"任务已创建 video_id={video_id} status={task.get('status')}")
    if not wait:
        return task
    if not video_id:
        raise RuntimeError(f"响应里没有 video_id: {task}")

    deadline = time.monotonic() + max_wait
    while time.monotonic() < deadline:
        try:
            t = query_video(video_id, api_key=api_key, model=model, timeout=request_timeout)
        except RuntimeError as exc:
            msg = str(exc)
            if "HTTP 429" in msg or any(f"HTTP 5{c}" in msg for c in "000123456789"):
                _log(f"临时错误，稍后重试同一任务: {msg}")
                time.sleep(poll_interval)
                continue
            raise
        status = t.get("status")
        _log(f"status={status} progress={t.get('progress')}")
        if status == "completed":
            if not t.get("url"):
                raise RuntimeError("completed 但顶层没有 url")
            if out:
                _log(f"视频已保存: {_download(t['url'], out)}")
            return t
        if status == "failed":
            raise RuntimeError(t.get("error") or "视频生成失败")
        time.sleep(poll_interval)
    raise TimeoutError(f"本地等待上限，可稍后用 video-query {video_id} 继续查询（任务未取消）")


# --------------------------------------------------------------------------- #
# CLI
# --------------------------------------------------------------------------- #
def _default_out(ext: str) -> str:
    return f"out/{time.strftime('%Y%m%d-%H%M%S')}.{ext}"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Agnes AI 生图 / 生视频客户端")
    ap.add_argument("--api-key", default=None,
                    help="API Key，默认读环境变量 / config.json / 内置默认")
    sub = ap.add_subparsers(dest="cmd", required=True)

    pi = sub.add_parser("image", help="文生图 / 图生图 / 多图合成")
    pi.add_argument("prompt")
    pi.add_argument("--model", default=CFG_IMAGE.get("model", IMAGE_MODEL),
                    help="生图模型，默认读 config.json 的 image.model")
    pi.add_argument("--size", default=CFG_IMAGE.get("size", "1K"), help="1K/2K/3K/4K")
    pi.add_argument("--ratio", default=CFG_IMAGE.get("ratio"), help="1:1 3:4 4:3 16:9 9:16 2:3 3:2 21:9")
    pi.add_argument("--image", action="append", default=[], help="输入图，可重复；本地路径或 URL")
    pi.add_argument("--base64", action="store_true", help="用 b64_json 返回")
    pi.add_argument("--out", default=None, help="输出文件，默认 out/<时间戳>.png")
    pi.add_argument("--timeout", type=int, default=300)

    pv = sub.add_parser("video", help="创建视频任务并可选轮询下载")
    pv.add_argument("prompt")
    pv.add_argument("--model", default=CFG_VIDEO.get("model", VIDEO_MODEL_25), choices=VIDEO_MODELS)
    pv.add_argument("--mode", default=CFG_VIDEO.get("mode", "text"), choices=["text", "keyframe", "reference"])
    pv.add_argument("--seconds", default=CFG_VIDEO.get("seconds", "5"), help="4-12 的字符串")
    pv.add_argument("--size", default=CFG_VIDEO.get("size"), help="2.5-flash 固定 720P；3.0 用 1080P")
    pv.add_argument("--aspect-ratio", default=CFG_VIDEO.get("aspect_ratio", "16:9"))
    pv.add_argument("--first-frame")
    pv.add_argument("--last-frame")
    pv.add_argument("--image", action="append", default=[])
    pv.add_argument("--audio", action="append", default=[])
    pv.add_argument("--seed", type=int, default=None)
    pv.add_argument("--out", default=None, help="输出 mp4，默认 out/<时间戳>.mp4")
    pv.add_argument("--wait", action=argparse.BooleanOptionalAction,
                    default=CFG_VIDEO.get("wait", True), help="轮询直到完成并下载，默认开；--no-wait 关闭")
    pv.add_argument("--poll-interval", type=int, default=CFG_VIDEO.get("poll_interval", 5))
    pv.add_argument("--max-wait", type=int, default=CFG_VIDEO.get("max_wait", 3600))
    pv.add_argument("--request-timeout", type=int, default=CFG_VIDEO.get("request_timeout", 180))

    pq = sub.add_parser("video-query", help="查询已有视频任务 / 续传下载")
    pq.add_argument("video_id")
    pq.add_argument("--model", default=CFG_VIDEO.get("model", VIDEO_MODEL_25), choices=VIDEO_MODELS)
    pq.add_argument("--out", default=None)
    pq.add_argument("--timeout", type=int, default=180)

    args = ap.parse_args(argv)
    api_key = resolve_api_key(args.api_key)

    try:
        if args.cmd == "image":
            result = generate_image(
                args.prompt, api_key=api_key, model=args.model, size=args.size, ratio=args.ratio,
                images=args.image or None, return_base64=args.base64,
                out=args.out or _default_out("png"), timeout=args.timeout,
            )
        elif args.cmd == "video":
            result = generate_video(
                args.prompt, api_key=api_key, model=args.model, mode=args.mode,
                seconds=args.seconds, size=args.size, aspect_ratio=args.aspect_ratio,
                first_frame=args.first_frame, last_frame=args.last_frame,
                images=args.image or None, audios=args.audio or None, seed=args.seed,
                out=args.out or _default_out("mp4") if args.wait else None,
                wait=args.wait, poll_interval=args.poll_interval,
                max_wait=args.max_wait, request_timeout=args.request_timeout,
            )
        else:  # video-query
            result = query_video(args.video_id, api_key=api_key,
                                 model=args.model, timeout=args.timeout)
            if result.get("status") == "completed" and result.get("url") and args.out:
                _log(f"视频已保存: {_download(result['url'], args.out)}")
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:  # noqa: BLE001
        _log(f"失败: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
