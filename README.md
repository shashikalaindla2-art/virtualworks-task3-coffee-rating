# Task 3 — Coffee Rating Application

A full-stack **Coffee Rating Application** built with **Python (Flask)**, **SQLite**, **HTML**, **CSS**, and **JavaScript** where users vote on coffee items with a button, persist vote counts in SQLite (`coffee_votes.db`), search/filter/sort blends, add new items, and view the live vote log.

## How to Run in VS Code
1. Extract `task3-coffee-rating-v2.zip` and open the `task3-coffee-rating-v2` folder in VS Code.
2. Open the terminal (`Ctrl + ~`), create and activate a virtual environment:
   ```bash
   python -m venv venv
   venv\Scripts\activate
   ```
3. Install dependencies and start the Flask server:
   ```bash
   pip install --no-input --disable-pip-version-check -r requirements.txt
   python app.py
   ```
4. Open `http://127.0.0.1:5000` in your browser.
