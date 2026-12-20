#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
quick.py — 极简入口：只丢提示词，其余全走 config.json（视频默认 720P 免费档）

用法：
  python quick.py "雨夜未来城市，霓虹倒影，电影运镜"        # 生成视频并下载 mp4
  python quick.py -i "一只戴宇航头盔的橘猫"                 # 生成图片并下载 png
  python quick.py "一只猫在奔跑" --seconds 8 --ratio 9:16   # 临时覆盖个别参数
"""
from __future__ import annotations

import argparse
import time

from agnes_media import CFG_IMAGE, CFG_VIDEO, generate_image, generate_video, resolve_api_key


def main() -> int:
    ap = argparse.ArgumentParser(description="Agnes 极简入口（默认 720P 免费视频）")
    ap.add_argument("prompt")
    ap.add_argument("-i", "--image", action="store_true", help="生成图片而不是视频")
    ap.add_argument("--size", default=None, help="图片档位 1K/2K/3K/4K，或视频分辨率")
    ap.add_argument("--ratio", default=None, help="图片/视频宽高比")
    ap.add_argument("--seconds", default=None, help="视频时长 4-12 字符串")
    ap.add_argument("--out", default=None, help="输出文件路径")
    args = ap.parse_args()

    key = resolve_api_key()
    stamp = time.strftime("%Y%m%d-%H%M%S")
    try:
        if args.image:
            out = args.out or f"out/img-{stamp}.png"
            result = generate_image(
                args.prompt, api_key=key,
                size=args.size or CFG_IMAGE.get("size", "1K"),
                ratio=args.ratio or CFG_IMAGE.get("ratio"),
                out=out,
            )
            saved = out
        else:
            out = args.out or f"out/video-{stamp}.mp4"
            result = generate_video(
                args.prompt, api_key=key,
                model=CFG_VIDEO.get("model", "agnes-video-2.5-flash"),
                size=args.size or CFG_VIDEO.get("size", "720P"),
                seconds=args.seconds or CFG_VIDEO.get("seconds", "5"),
                aspect_ratio=args.ratio or CFG_VIDEO.get("aspect_ratio", "16:9"),
                out=out,
                wait=True,
            )
            saved = out
        print(f"[quick] 完成 -> {saved}")
        return 0
    except Exception as exc:  # noqa: BLE001
        print(f"[quick] 失败: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
