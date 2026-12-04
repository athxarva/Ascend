"""Run locally in Terminal; key input is hidden and never printed."""
from getpass import getpass
from pathlib import Path
import os
import re
import subprocess
import sys

def normalize_key(value):
    value = value.strip().replace('\x1b[200~', '').replace('\x1b[201~', '')
    value = re.sub(r'^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY)\s*=\s*', '', value)
    if len(value) >= 2 and (value[0], value[-1]) in [('"', '"'), ("'", "'"), ('“', '”'), ('‘', '’')]:
        value = value[1:-1].strip()
    return value


clipboard_mode = '--clipboard' in sys.argv[1:]
path = Path(__file__).resolve().parents[1] / '.env.local'
if clipboard_mode:
    print('Open Google AI Studio and use the Copy button beside your API key.')
    print('Then return here and press Enter. Do not paste the key or copy anything else.')
else:
    print('Copy the key from Google AI Studio. Paste below and press Enter.')
    print('Nothing will appear while you paste—not even dots. This is normal.')
for attempt in range(3):
    try:
        if clipboard_mode:
            input('Press Enter when the key is copied: ')
            result = subprocess.run(['/usr/bin/pbpaste'], capture_output=True, text=True)
            if result.returncode:
                raise SystemExit('Could not read the clipboard; nothing changed.')
            key = normalize_key(result.stdout)
        else:
            key = normalize_key(getpass('Gemini API key (hidden): '))
    except (EOFError, KeyboardInterrupt):
        raise SystemExit('\nSetup cancelled; nothing changed.')
    if not key:
        print('No text was received. Run this in Terminal, paste with Cmd+V, then press Enter.')
    elif any(ord(c) < 33 or ord(c) > 126 for c in key):
        print('The copied text includes spaces, line breaks, or non-ASCII characters. Nothing saved. Copy the full unmasked key value.')
    elif len(key) > 4096:
        print('The copied text is too long to be a key. Nothing saved.')
    else:
        break
else:
    raise SystemExit('Key was not saved after three attempts; nothing changed.')
text = path.read_text() if path.exists() else ''
updates = {'AI_PROVIDER': 'gemini', 'GEMINI_API_KEY': key, 'GEMINI_MODEL': 'gemini-3.5-flash-lite'}
lines = [line for line in text.splitlines() if line.split('=', 1)[0].strip() not in updates]
lines.extend(f'{name}={value}' for name, value in updates.items())
fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
os.fchmod(fd, 0o600)
with os.fdopen(fd, 'w') as file:
    file.write('\n'.join(lines) + '\n')
print('Gemini key saved locally (not yet verified by Google). Restart Ascend to activate it.')
