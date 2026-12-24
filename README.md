# ⌨️ TypoPulse — Premium Typing Speed Test

TypoPulse is a high-fidelity, responsive typing speed test application inspired by Monkeytype. It is an independent project with its own code and design, and is not affiliated with Monkeytype. Built as a portfolio project, it demonstrates a complete full-stack workflow combining a Python **Flask** backend (utilizing the **Application Factory** and **Blueprint** patterns), **SQLite** database records, **Tailwind CSS v3** modern interface design, and **Chart.js** data visualizations.

---

## 🚀 Key Features

*   **Zero-Input Latency Typing Engine:** Custom client-side JavaScript captures input events directly to support fast and responsive typing feedback.
*   **Smooth Gliding Caret:** An absolute-positioned custom cursor that glides smoothly from character to character using element coordinates.
*   **Active Visual Feedback:** Standard letter highlighting (green for correct, red for incorrect, and support for typing extra letters).
*   **Dynamic Viewport Line-Scrolling:** Automatically calculates line breaks and scrolls the word list upward once you type past the second line.
*   **Real-time & Final Performance Charts:** Utilizes Chart.js to capture and plot second-by-second WPM performance at the end of the test.
*   **Weak-Key Practice:** Tracks the letters you mistype or type slowly, shows them as a keyboard heatmap, and builds practice tests from them.
*   **Daily Goal & Streaks:** Set how many weak-key tests to do each day, build a streak, and see each letter's speed and accuracy change over time.
*   **Command Menu:** Press Esc to search and change any mode, theme, font or setting.
*   **Results Review:** Repeat a test, practice missed words, browse word history or watch a replay.
*   **Varied Text:** Timed, word-count and quote modes, with optional punctuation and numbers.
*   **Secure Authentication System:** Register/Login flow with hashed passwords, CSRF protection and server-side checks on submitted results.
*   **Developer Dashboard:** Track metrics over time, including Total Tests taken, Average Speed (WPM), Average Accuracy (%), and Personal Best records.

---

## 🛠️ Technology Stack

*   **Backend:** Python 3.10+, Flask (Application Factory & Blueprints), Flask-SQLAlchemy, Flask-Login
*   **Frontend:** HTML5, Tailwind CSS v3 (Play CDN), FontAwesome Icons
*   **Database:** SQLite (file-based database)
*   **Charts:** Chart.js v4+

---

## 📁 Project Structure

```text
TypoPulse/
├── run.py                   # Entry point
├── requirements.txt         # App dependencies
├── requirements-dev.txt     # Adds the test tools
├── .env.example             # Template for your .env file
├── tests/                   # Python tests, and JavaScript tests in tests/js
└── app/
    ├── __init__.py          # Application factory
    ├── core/                # Extensions, models, input validation, word generation
    ├── routes/              # One blueprint per area: index, auth, dashboard, profile, settings
    ├── static/              # CSS, JavaScript, word list and quotes
    └── templates/           # Jinja2 pages
```

---

## ⚙️ Installation & Local Setup

Follow these steps to run the application locally on your computer:

### 1. Clone the repository
```bash
git clone https://github.com/Fikkkkkkkkkk/TypoPulse.git
cd TypoPulse
```

### 2. Initialize Virtual Environment
```bash
# Create the environment
python -m venv .venv

# Activate it (Windows PowerShell)
.\.venv\Scripts\Activate.ps1

# Activate it (Mac/Linux/Git Bash)
source .venv/bin/activate
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Create Your `.env` File
Copy `.env.example` to `.env`, then set `SECRET_KEY`. You can generate one with:
```bash
python -c "import secrets; print(secrets.token_hex(32))"
```
Set `FLASK_DEBUG=1` for local development only.

### 5. Run the Application
```bash
python run.py
```

The server will initialize the local database file `instance/typing_test.db` and start running. Open your browser and navigate to:
👉 **`http://127.0.0.1:5000`**

### Run the Tests
```bash
pip install -r requirements-dev.txt
python -m pytest
node --test tests/js/scoring.test.js
```

---

## 📊 Database Schema

```mermaid
erDiagram
    USERS {
        int id PK
        string username
        string email
        string password_hash
        datetime created_at
    }
    TEST_RESULTS {
        int id PK
        int user_id FK
        float wpm
        float accuracy
        int duration
        string mode
        datetime timestamp
    }
    KEY_STATS {
        int user_id PK, FK
        string key PK
        float hits
        float misses
        float total_ms
        float timed
    }
    USERS ||--o{ TEST_RESULTS : "takes"
    USERS ||--o{ KEY_STATS : "has"
```
