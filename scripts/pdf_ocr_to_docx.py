import json
import sys


def main():
    if len(sys.argv) < 3:
        print(json.dumps({'ok': False, 'error': 'missing input/output'}))
        return
    try:
        import fitz
        import numpy as np
        from PIL import Image
        from docx import Document
        from rapidocr_onnxruntime import RapidOCR

        pdf = fitz.open(sys.argv[1])
        out = Document()
        engine = RapidOCR()
        pages = min(len(pdf), 30)
        for page_index in range(pages):
            page = pdf[page_index]
            pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
            image = Image.frombytes('RGB', [pix.width, pix.height], pix.samples)
            result, _ = engine(np.array(image))
            items = []
            for item in result or []:
                box, text = item[0], str(item[1]).strip()
                if not text:
                    continue
                ys = [float(p[1]) for p in box]
                xs = [float(p[0]) for p in box]
                items.append({'text': text, 'y': sum(ys) / len(ys), 'x': min(xs)})
            items.sort(key=lambda entry: (entry['y'], entry['x']))
            lines = []
            for entry in items:
                if lines and abs(lines[-1]['y'] - entry['y']) < 14:
                    lines[-1]['parts'].append(entry)
                else:
                    lines.append({'y': entry['y'], 'parts': [entry]})
            for line in lines:
                parts = sorted(line['parts'], key=lambda entry: entry['x'])
                out.add_paragraph(' '.join(part['text'] for part in parts))
            if page_index < pages - 1:
                out.add_page_break()
        if pages == 0:
            out.add_paragraph('')
        out.save(sys.argv[2])
        print(json.dumps({'ok': True, 'pages': pages}))
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({'ok': False, 'error': str(exc)[:400]}, ensure_ascii=False))


if __name__ == '__main__':
    main()
