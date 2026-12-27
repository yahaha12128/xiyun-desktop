import json
import sys

try:
    from pdf2docx import Converter

    if len(sys.argv) < 3:
        print(json.dumps({'ok': False, 'error': 'missing input/output'}))
    else:
        converter = Converter(sys.argv[1])
        try:
            converter.convert(sys.argv[2])
        finally:
            converter.close()
        print(json.dumps({'ok': True}))
except Exception as exc:  # noqa: BLE001
    print(json.dumps({'ok': False, 'error': str(exc)[:400]}, ensure_ascii=False))
