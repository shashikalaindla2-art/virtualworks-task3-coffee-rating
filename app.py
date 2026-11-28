import os
import sqlite3
from datetime import datetime
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "coffee_votes.db")

SEED_COFFEES = [
    (
        "Ethiopian Yirgacheffe",
        "Bright floral aroma, bergamot notes, and crisp citrus finish.",
        "Light Roast",
        "Pour Over",
        125,
    ),
    (
        "Sumatra Mandheling",
        "Rich earthy body with dark cocoa depth and warm spice.",
        "Dark Roast",
        "French Press",
        110,
    ),
    (
        "Cold Brew Nitro",
        "Silky nitrogen-infused cold brew with sweet creamy texture.",
        "Medium-Dark",
        "Nitro Tap",
        120,
    ),
    (
        "Vanilla Bean Latte",
        "Double espresso balanced with steamed milk and real vanilla pod.",
        "Medium Roast",
        "Espresso",
        135,
    ),
    (
        "Mexican Chiapas",
        "Smooth nutty sweetness with toasted almond and milk chocolate.",
        "Medium Roast",
        "Drip Brewer",
        104,
    ),
    (
        "Classic Cold Brew",
        "Slow-steeped 18-hour cold extraction with low acidity and clean finish.",
        "Medium Roast",
        "Cold Steep",
        92,
    ),
]


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS coffees (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                notes TEXT NOT NULL,
                roast_level TEXT NOT NULL DEFAULT 'Medium Roast',
                brew_method TEXT NOT NULL DEFAULT 'Espresso',
                votes INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS vote_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                coffee_id INTEGER NOT NULL,
                coffee_name TEXT NOT NULL,
                votes_after INTEGER NOT NULL,
                recorded_at TEXT NOT NULL
            )
            """
        )
        count = conn.execute("SELECT COUNT(*) AS cnt FROM coffees").fetchone()["cnt"]
        if count == 0:
            now_str = datetime.now().strftime("%b %d, %Y %I:%M %p")
            for name, notes, roast, brew, votes in SEED_COFFEES:
                conn.execute(
                    """
                    INSERT INTO coffees (name, notes, roast_level, brew_method, votes, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (name, notes, roast, brew, votes, now_str),
                )
        conn.commit()


def fetch_coffees(sort_by="votes", search="", roast=""):
    allowed_sorts = {
        "votes": "votes DESC, id ASC",
        "name": "LOWER(name) ASC",
        "newest": "id DESC",
    }
    order_clause = allowed_sorts.get(sort_by, "votes DESC, id ASC")

    query = "SELECT id, name, notes, roast_level, brew_method, votes, updated_at FROM coffees WHERE 1=1"
    params = []

    if search:
        query += " AND (LOWER(name) LIKE ? OR LOWER(notes) LIKE ? OR LOWER(brew_method) LIKE ?)"
        like_term = f"%{search.lower()}%"
        params.extend([like_term, like_term, like_term])

    if roast and roast.lower() != "all":
        query += " AND LOWER(roast_level) = ?"
        params.append(roast.lower())

    query += f" ORDER BY {order_clause}"

    with get_db() as conn:
        rows = conn.execute(query, params).fetchall()
        total_votes = conn.execute("SELECT COALESCE(SUM(votes), 0) AS total FROM coffees").fetchone()["total"]
        total_items = conn.execute("SELECT COUNT(*) AS cnt FROM coffees").fetchone()["cnt"]
        leader = conn.execute("SELECT name, votes FROM coffees ORDER BY votes DESC, id ASC LIMIT 1").fetchone()
        recent_events = conn.execute(
            "SELECT id, coffee_id, coffee_name, votes_after, recorded_at FROM vote_events ORDER BY id DESC LIMIT 12"
        ).fetchall()

    return {
        "coffees": [dict(r) for r in rows],
        "stats": {
            "total_votes": total_votes,
            "total_items": total_items,
            "leader_name": leader["name"] if leader else "None",
            "leader_votes": leader["votes"] if leader else 0,
        },
        "recent_events": [dict(ev) for ev in recent_events],
    }


@app.route("/", methods=["GET"])
def index():
    return render_template("index.html")


@app.route("/api/coffees", methods=["GET"])
def get_coffees():
    sort_by = (request.args.get("sort") or "votes").strip().lower()
    search = (request.args.get("search") or "").strip()
    roast = (request.args.get("roast") or "all").strip()
    payload = fetch_coffees(sort_by=sort_by, search=search, roast=roast)
    return jsonify({"ok": True, **payload}), 200


@app.route("/api/coffees/<int:coffee_id>/vote", methods=["POST"])
def vote_coffee(coffee_id):
    now_str = datetime.now().strftime("%b %d, %Y %I:%M %p")
    with get_db() as conn:
        cur = conn.execute(
            """
            UPDATE coffees
            SET votes = votes + 1, updated_at = ?
            WHERE id = ?
            """,
            (now_str, coffee_id),
        )
        if cur.rowcount == 0:
            conn.commit()
            return jsonify({"ok": False, "error": "Coffee item not found."}), 404
        row = conn.execute(
            "SELECT id, name, notes, roast_level, brew_method, votes, updated_at FROM coffees WHERE id = ?",
            (coffee_id,),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO vote_events (coffee_id, coffee_name, votes_after, recorded_at)
            VALUES (?, ?, ?, ?)
            """,
            (row["id"], row["name"], row["votes"], now_str),
        )
        conn.commit()

    sort_by = (request.args.get("sort") or "votes").strip().lower()
    search = (request.args.get("search") or "").strip()
    roast = (request.args.get("roast") or "all").strip()
    updated_payload = fetch_coffees(sort_by=sort_by, search=search, roast=roast)

    return (
        jsonify(
            {
                "ok": True,
                "message": f"Vote recorded for {row['name']} ({row['votes']} total votes).",
                "coffee": dict(row),
                "stats": updated_payload["stats"],
                "recent_events": updated_payload["recent_events"],
            }
        ),
        200,
    )


@app.route("/api/coffees", methods=["POST"])
def add_coffee():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        data = request.form.to_dict()

    name = (data.get("name") or "").strip()
    notes = (data.get("notes") or "").strip()
    roast_level = (data.get("roast_level") or "Medium Roast").strip() or "Medium Roast"
    brew_method = (data.get("brew_method") or "Espresso").strip() or "Espresso"

    errors = {}
    if not name:
        errors["name"] = "Coffee name is required."
    if not notes:
        errors["notes"] = "Tasting notes or description is required."

    if errors:
        return jsonify({"ok": False, "error": "Please enter a coffee name and description.", "fields": errors}), 400

    now_str = datetime.now().strftime("%b %d, %Y %I:%M %p")
    try:
        with get_db() as conn:
            cur = conn.execute(
                """
                INSERT INTO coffees (name, notes, roast_level, brew_method, votes, updated_at)
                VALUES (?, ?, ?, ?, 1, ?)
                """,
                (name, notes, roast_level, brew_method, now_str),
            )
            new_id = cur.lastrowid
            row = conn.execute(
                "SELECT id, name, notes, roast_level, brew_method, votes, updated_at FROM coffees WHERE id = ?",
                (new_id,),
            ).fetchone()
            conn.execute(
                """
                INSERT INTO vote_events (coffee_id, coffee_name, votes_after, recorded_at)
                VALUES (?, ?, ?, ?)
                """,
                (row["id"], row["name"], row["votes"], now_str),
            )
            conn.commit()
    except sqlite3.IntegrityError:
        return (
            jsonify(
                {
                    "ok": False,
                    "error": "A coffee with that name already exists.",
                    "fields": {"name": "Duplicate coffee name."},
                }
            ),
            409,
        )

    return jsonify({"ok": True, "message": f"Added {row['name']} to the rating board!", "coffee": dict(row)}), 201


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", 5000))
    app.run(host="127.0.0.1", port=port, debug=True)
