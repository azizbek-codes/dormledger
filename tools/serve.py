# Mahalliy sinov serveri (faqat kompyuterda). Oddiy `python3 -m http.server` bir vaqtda ko‘p
# modul so‘ralganda navbati (5 ta) to‘lib, ulanishni uzib qo‘yadi. Bu yerda navbat katta.
import functools, http.server, os, sys
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8771
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
Server(('127.0.0.1', port), Handler).serve_forever()
