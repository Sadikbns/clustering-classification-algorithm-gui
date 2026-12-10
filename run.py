"""Start the app:  python run.py   then open http://127.0.0.1:5000"""
import webbrowser
from threading import Timer

from backend.app import create_app

HOST, PORT = "127.0.0.1", 5000

if __name__ == "__main__":
    Timer(1.0, lambda: webbrowser.open(f"http://{HOST}:{PORT}")).start()
    create_app().run(host=HOST, port=PORT, debug=False)
