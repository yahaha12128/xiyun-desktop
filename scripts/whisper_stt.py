import json
import sys
import wave

import numpy as np


def read_wav(path: str):
    with wave.open(path, 'rb') as w:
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
    if len(sys.argv) < 2:
        print(json.dumps({'ok': False, 'text': '', 'error': 'missing audio path'}, ensure_ascii=False))
        return
    wav_path = sys.argv[1]
    lang = sys.argv[2] if len(sys.argv) > 2 else 'auto'
    try:
        audio = read_wav(wav_path)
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
        kwargs = {}
        if lang and lang != 'auto':
            kwargs['generate_kwargs'] = {'language': lang, 'task': 'transcribe'}
        result = asr({'raw': audio, 'sampling_rate': 16000}, **kwargs)
        text = str(result.get('text', '') if isinstance(result, dict) else result).strip()
        print(json.dumps({'ok': True, 'text': text}, ensure_ascii=False))
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({'ok': False, 'text': '', 'error': str(exc)[:300]}, ensure_ascii=False))


if __name__ == '__main__':
    main()
