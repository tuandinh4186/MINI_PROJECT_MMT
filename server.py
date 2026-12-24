"""Local demo. No external TCP target or user-provided files."""
import asyncio, csv, io, socket, sys, threading, time, webbrowser
from pathlib import Path
import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles

app = FastAPI(docs_url=None, redoc_url=None)
@app.get('/health')
def health():
    return {'status':'ok'}

def experiment():
    """One process, two nonblocking TCP endpoints on IPv4 loopback."""
    with socket.socket() as listener, socket.socket() as client:
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 16384)
        client.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, 16384)
        listener.bind(('127.0.0.1', 0))
        listener.listen(1)
        client.connect(listener.getsockname())
        peer, _ = listener.accept()
        with peer:
            peer.setblocking(False)
            client.setblocking(False)
            data = bytes(8192)
            start = time.monotonic()
            sent = read = blocks = 0
            for i in range(1, 33):
                until = start + i/4
                while time.monotonic() < until:
                    if sent < 16*1024**2:
                        try:
                            sent += client.send(data)
                        except BlockingIOError:
                            blocks += 1
                    if i > 12:
                        try:
                            read += len(peer.recv(8192))
                        except BlockingIOError:
                            pass
                    time.sleep(.004)
                yield dict(seconds=round(time.monotonic()-start,3),port=listener.getsockname()[1],
                           rcvbuf=peer.getsockopt(socket.SOL_SOCKET,socket.SO_RCVBUF),
                           sent=sent,read=read,blocked=blocks)

lock = asyncio.Lock()
@app.websocket('/live')
async def live(ws: WebSocket):
    if ws.headers.get('origin') not in ('http://'+ws.headers['host'],'https://'+ws.headers['host']):
        return await ws.close()
    await ws.accept()
    if lock.locked():
        await ws.send_json({'error':'Đang đo ở cửa sổ khác.'})
        return await ws.close()
    async with lock:
        try:
            stream = experiment()
            while (row := await asyncio.to_thread(next, stream, None)) is not None:
                await ws.send_json(row)
            await ws.close()
        except (WebSocketDisconnect,OSError):
            pass
        finally:
            stream.close()

app.mount('/', StaticFiles(directory=Path(__file__).parent/'web', html=True))
if __name__=='__main__':
    if '--measure' in sys.argv:
        writer=None
        for row in experiment():
            if writer is None:
                writer=csv.DictWriter(sys.stdout,fieldnames=row,lineterminator='\n')
                writer.writeheader()
            writer.writerow(row)
    else:
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            url='http://127.0.0.1:'+str(sock.getsockname()[1])
            print('FlowSim  '+url+'   |   Ctrl+C to stop',flush=True)
            if '--test' not in sys.argv:
                threading.Timer(1.2, webbrowser.open, args=(url,)).start()
            uvicorn.Server(uvicorn.Config(app,ws='websockets',log_level='warning')).run(sockets=[sock])
