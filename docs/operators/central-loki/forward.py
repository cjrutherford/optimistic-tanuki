"""Forward only the dedicated sanitized nginx log, checkpointing after ACK."""
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

log = Path('/opt/swag/config/log/ot-edge/events.jsonl')
state = Path(os.environ['STATE_DIRECTORY']) / 'offset'
token = (Path(os.environ['CREDENTIALS_DIRECTORY']) / 'token').read_text().strip()
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def send(batch):
    request = urllib.request.Request(
        'http://100.110.139.111:13100/events', data=batch,
        headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/x-ndjson'})
    with opener.open(request, timeout=12) as response:
        if response.status != 204:
            raise RuntimeError('Unexpected ingestion status')


def follow():
    inode, offset = json.loads(state.read_text()) if state.exists() else (0, 0)
    previous = log.with_suffix('.jsonl.1')
    source = previous if previous.exists() and previous.stat().st_ino == inode else log
    with source.open('rb') as stream:
        current = os.fstat(stream.fileno())
        if current.st_ino == inode and current.st_size >= offset:
            stream.seek(offset)
        delay = 1
        while True:
            start = stream.tell()
            chunk = stream.read(65536)
            end = chunk.rfind(b'\n') + 1
            stream.seek(start + end)
            if not end:
                time.sleep(1)
                if log.exists() and log.stat().st_ino != current.st_ino and os.fstat(stream.fileno()).st_size == start:
                    # nginx has reopened the active file after rotation.
                    state.write_text('[0,0]')
                    return
                continue
            try:
                send(chunk[:end])
            except (OSError, urllib.error.URLError, RuntimeError) as error:
                print('Retrying delivery', getattr(error, 'code', type(error).__name__), flush=True)
                stream.seek(start)
                time.sleep(delay)
                delay = min(60, delay * 2)
                continue
            delay = 1
            temporary = state.with_suffix('.tmp')
            temporary.write_text(json.dumps([current.st_ino, stream.tell()]))
            temporary.replace(state)


while True:
    try:
        follow()
    except FileNotFoundError:
        time.sleep(2)
