import base64
import io
import json
import sys
import wave

import numpy as np


def decode_wav(data: bytes):
    with wave.open(io.BytesIO(data), 'rb') as w:
        channels = w.getnchannels()
        width = w.getsampwidth()
        rate = w.getframerate()
        frames = w.readframes(w.getnframes())
    if width == 2:
        audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    elif width == 1:
        audio = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    elif width == 4:
        audio = np.frombuffer(frames, dtype=np.int32).astype(np.float32) / 2147483648.0
    else:
        raise ValueError('unsupported wav sample width')
    if channels > 1:
        audio = audio.reshape(-1, channels).mean(axis=1)
    if rate != 16000:
        import torch
        import torchaudio

        tensor = torch.from_numpy(audio.copy()).unsqueeze(0)
        audio = torchaudio.functional.resample(tensor, rate, 16000).squeeze(0).numpy()
    return audio


def main():
    try:
        import torch
        from transformers import pipeline

        device = 0 if torch.cuda.is_available() else -1
        dtype = torch.float16 if device == 0 else torch.float32
        asr = pipeline(
            'automatic-speech-recognition',
            model='openai/whisper-small',
            device=device,
            torch_dtype=dtype,
        )
        print(json.dumps({'ready': True}), flush=True)
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({'ready': False, 'error': str(exc)[:300]}), flush=True)
        return
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get('id')
            wav = base64.b64decode(req.get('audio', ''))
            audio = decode_wav(wav)
            lang = req.get('lang', 'auto')
            kwargs = {}
            if lang and lang != 'auto':
                kwargs['generate_kwargs'] = {'language': lang, 'task': 'transcribe'}
            result = asr({'raw': audio, 'sampling_rate': 16000}, **kwargs)
            text = str(result.get('text', '') if isinstance(result, dict) else result).strip()
            print(json.dumps({'id': req_id, 'ok': True, 'text': text}, ensure_ascii=False), flush=True)
        except Exception as exc:  # noqa: BLE001
            print(json.dumps({'id': req_id, 'ok': False, 'text': '', 'error': str(exc)[:300]}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
