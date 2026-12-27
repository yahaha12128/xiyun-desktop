import json
import re
import sys

import numpy as np
from PIL import Image


def join_fragments(boxes):
    boxes = sorted(boxes, key=lambda b: b['x'])
    text = ''
    prev_box = None
    for box in boxes:
        piece = box['text'].strip()
        if not piece:
            continue
        if not text:
            text = piece
            prev_box = box
            continue
        gap = box['x'] - ((prev_box['x'] + prev_box['w']) if prev_box else box['x'])
        prev = text[-1]
        nxt = piece[0]
        need_space = (
            gap > max(4.0, 0.18 * min(box['h'], 20))
            or bool(re.search(r'[A-Za-z0-9,.;:!?]$', prev))
            or bool(re.match(r'[A-Za-z0-9]', nxt))
        )
        if re.match(r'[぀-ヿ㐀-鿿가-힯]', prev) and re.match(
            r'[぀-ヿ㐀-鿿가-힯]', nxt
        ):
            need_space = False
        text += (' ' if need_space else '') + piece
        prev_box = box
    return text


def main():
    if len(sys.argv) < 2:
        print(json.dumps({'ok': False, 'lines': [], 'error': 'missing image path'}))
        return
    try:
        from rapidocr_onnxruntime import RapidOCR

        engine = RapidOCR()
        img = Image.open(sys.argv[1]).convert('RGB')
        factor = 2 if max(img.width, img.height) < 1400 else 1
        if factor > 1:
            img = img.resize((img.width * factor, img.height * factor), Image.LANCZOS)
        result, _ = engine(np.array(img))
        raw = []
        for item in result or []:
            box, text, score = item[0], str(item[1]), float(item[2])
            xs = [float(p[0]) / factor for p in box]
            ys = [float(p[1]) / factor for p in box]
            text = text.strip()
            if not text:
                continue
            raw.append(
                {
                    'text': text,
                    'x': min(xs),
                    'y': min(ys),
                    'w': max(xs) - min(xs),
                    'h': max(ys) - min(ys),
                    'score': score,
                }
            )
        # Merge OCR fragments lying on the same visual line, then sort top-to-bottom.
        raw.sort(key=lambda b: (b['y'], b['x']))
        rows = []
        for box in raw:
            center = box['y'] + box['h'] / 2
            placed = None
            for row in rows:
                rcenter = row['y'] + row['h'] / 2
                overlap = min(row['y'] + row['h'], box['y'] + box['h']) - max(row['y'], box['y'])
                if abs(center - rcenter) <= max(8.0, 0.55 * min(row['h'], box['h'])) or overlap > 0.55 * min(row['h'], box['h']):
                    placed = row
                    break
            if placed is None:
                rows.append({**box, 'pieces': [box]})
            else:
                placed['pieces'].append(box)
                x0 = min(placed['x'], box['x'])
                y0 = min(placed['y'], box['y'])
                x1 = max(placed['x'] + placed['w'], box['x'] + box['w'])
                y1 = max(placed['y'] + placed['h'], box['y'] + box['h'])
                placed.update({'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0})
        lines = []
        for row in sorted(rows, key=lambda r: r['y']):
            text = join_fragments(row['pieces'])
            if not text:
                continue
            lines.append({'text': text, 'x': row['x'], 'y': row['y'], 'w': row['w'], 'h': row['h'], 'score': row.get('score', 1.0)})
        print(json.dumps({'ok': True, 'lines': lines}, ensure_ascii=False))
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({'ok': False, 'lines': [], 'error': str(exc)[:300]}, ensure_ascii=False))


if __name__ == '__main__':
    main()
