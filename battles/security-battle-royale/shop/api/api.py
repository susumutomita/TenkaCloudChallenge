"""The API of the shop. nginx hands it every request that starts with /api/v1/.

WARNING: this program has holes on purpose. It belongs to an exercise about finding and closing
them. Do not copy it into a real shop.
"""
import os
import sqlite3
import subprocess

import requests
from flask import Flask, jsonify, request

app = Flask(__name__)
STAFF_KEY = os.environ["STAFF_KEY"]


def ask(query, values=()):
    """Asks the database. Every ? in the query stands for one of the values."""
    database = sqlite3.connect("file:/data/shop.db?mode=ro", uri=True)
    try:
        return database.execute(query, values).fetchall()
    finally:
        database.close()


@app.get("/api/v1/status")
def status():
    return "The API is up."


@app.post("/api/v1/login")
def login():
    """A customer signs in with a name and a password."""
    given = request.get_json()
    name, password = given["name"], given["password"]
    found = ask(f"SELECT name FROM customers WHERE name = '{name}' AND password = '{password}'")
    if not found:
        return "Wrong name or password.", 403
    return jsonify(hello=found[0][0])


@app.get("/api/v1/customers")
def customers():
    """The list for our staff. Their page sends the staff key: /api/v1/customers?key=..."""
    return jsonify(ask("SELECT name, password FROM customers"))


@app.get("/api/v1/image")
def image():
    """Fetches a product picture: /api/v1/image?from=http://frontend/images/ember.svg"""
    answer = requests.get(request.args["from"], timeout=3)
    return answer.content, answer.status_code, {"Content-Type": answer.headers["Content-Type"]}


@app.get("/api/v1/settings")
def settings():
    """Only for programs on this machine."""
    if request.remote_addr != "127.0.0.1":
        return "Only from this machine.", 403
    return jsonify(staff_key=STAFF_KEY)


@app.get("/api/v1/maintenance")
def maintenance():
    """For the company that looked after our server until 2019."""
    tasks = {"system": ["uname", "-a"], "user": ["id"], "files": ["ls", "-l", "/app"]}
    return subprocess.check_output(tasks[request.args["run"]], text=True)
