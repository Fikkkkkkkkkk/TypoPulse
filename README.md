<div align="center">

<img src="app/static/img/favicon.svg" width="72" alt="">

# TypoPulse

**A typing test that finds the letters slowing you down, and helps you fix them.**

![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.0-000000?logo=flask&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-no_framework-F7DF1E?logo=javascript&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)

<img src="docs/screenshots/demo.gif" alt="Typing a test: letters light up as they are typed and the text scrolls line by line" width="860">

</div>

Most typing tests tell you how fast you are. TypoPulse also tracks every letter you type, works out which ones you miss or hesitate on, and builds practice tests around them. A daily goal, a streak and a chart for each letter show whether it's working.

## Features

### Practice your weak keys

Weak letters are picked from your own mistakes and timing. The redder the key, the more it needs work, and the practice words are chosen to use those letters.

![A practice test above a keyboard that highlights the weakest letters](docs/screenshots/practice.png)

### Watch each letter improve

Choose how many practice tests to do a day and keep your streak going. Pick any letter to see its speed and accuracy day by day.

![Daily goal, streak, weak-key keyboard and a chart of one letter's progress](docs/screenshots/weak-keys.png)

### Results that show where you slipped

Speed, raw speed, accuracy and consistency, plotted second by second. Repeat the test, practice the words you missed, look through your word history or watch a replay.

![Results page with a speed chart and test details](docs/screenshots/results.png)

### Your stats over time

Personal bests for every standard test, your speed over time, a year of activity and your recent tests.

![Stats page with personal bests and a speed chart](docs/screenshots/stats.png)

### Make it yours

Ten themes, 21 fonts, four caret styles, word spacing and key sounds. Press <kbd>Esc</kbd> during a test to search and change any of them.

| Themes | Command menu |
| --- | --- |
| ![The typing test in four themes](docs/screenshots/themes.png) | ![Searching for a theme in the command menu](docs/screenshots/command-menu.png) |

### And also

- Timed, word-count and quote tests, with optional punctuation and numbers
- Works on phones ([screenshot](docs/screenshots/phone.png))
- Usable without an account: guests get every test mode and weak-key practice

## Built with

| Part | Tools |
| --- | --- |
| Backend | Flask, Flask-SQLAlchemy, Flask-Login, Flask-WTF |
| Database | SQLite |
| Frontend | Jinja templates, plain JavaScript, Tailwind CSS, Chart.js |
| Tests | pytest and Node's built-in test runner |

## Under the hood

- **Results are checked on the server.** A score is only saved if it matches a test the server saw start, and if enough time has really passed.
- **Accounts are protected.** Passwords are hashed, forms carry CSRF tokens, repeated failed logins are blocked for a while, and changing a password signs out other devices.
- **Password reset links** work once, expire after an hour, and never reveal whether an email address has an account.
- **Uploaded pictures** are identified by their contents, not their file name.
- **Streaks follow your own time zone**, so a late-night session counts for the right day.
- **Recent typing counts for more.** Older letter data fades with each test, so your weak keys keep up with your progress.

## Run it yourself

You need Python 3.10 or newer.

**1. Get the code**

```bash
git clone https://github.com/Fikkkkkkkkkk/TypoPulse.git
cd TypoPulse
python -m venv .venv
```

**2. Activate the environment and install the packages**

```bash
source .venv/bin/activate       # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**3. Create your settings file**

Copy `.env.example` to `.env`, then set `SECRET_KEY` to the output of:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

For local development, also set `FLASK_DEBUG=1`. Password reset links are then printed in the terminal, so you don't need an email service.

**4. Start it**

```bash
python run.py
```

Open <http://127.0.0.1:5000>. The database is created the first time it runs.

### Settings

| Name | What it's for |
| --- | --- |
| `SECRET_KEY` | Signs logins and reset links. Required. |
| `DATABASE_URL` | Where data is stored. Defaults to a local SQLite file. |
| `FLASK_DEBUG` | `1` for local development, otherwise `0`. |
| `SITE_URL` | The site's public address, used in reset emails. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` | The email service that sends reset links. |
| `PROXY_COUNT` | How many proxies sit in front of the app. `0` when running locally. |

### Tests

```bash
pip install -r tests/requirements.txt
python -m pytest
node --test tests/js/scoring.test.js
```

## Project structure

```text
TypoPulse/
├── run.py                  Starts the app
├── app/
│   ├── __init__.py         App factory and settings
│   ├── core/               Models, checks, word generation, streaks, login limits, reset emails
│   ├── routes/             Pages and API, one file per area
│   ├── data/               Word list and quotes
│   ├── templates/          Pages, with auth/ and partials/
│   └── static/
│       ├── css/            Shared styles and one file per page
│       ├── js/lib/         Shared scripts: scoring, letter stats, themes, command menu, replay
│       ├── js/pages/       One script per page
│       ├── img/            Icon
│       └── uploads/        Profile pictures
├── tests/                  Python tests, with JavaScript tests in js/
└── docs/screenshots/       Pictures used in this README
```

<details>
<summary><b>Database tables</b></summary>

```mermaid
erDiagram
    USERS ||--o{ TEST_RESULTS : takes
    USERS ||--o{ KEY_STATS : "has overall"
    USERS ||--o{ KEY_DAYS : "has daily"
    USERS ||--o{ PRACTICE_DAYS : practises
    USERS {
        int id PK
        string username
        string email
        string password_hash
        int started_tests
        int practice_goal
        string avatar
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
    KEY_DAYS {
        int user_id PK, FK
        date day PK
        string key PK
        int hits
        int misses
        float total_ms
        int timed
    }
    PRACTICE_DAYS {
        int user_id PK, FK
        date day PK
        int tests
        int goal
    }
```

A separate `attempts` table briefly records failed logins and reset requests, to limit repeats.

</details>

---

Inspired by [Monkeytype](https://monkeytype.com). TypoPulse is an independent project with its own code and design, and isn't affiliated with it. Screenshots show a demo account with sample data.
