# HarvestRelay AI
**Adaptics 2026 | Full-stack open-innovation hackathon prototype**

HarvestRelay helps farmers match time-sensitive surplus produce to local buyers, split supply across available demand, pool accepted orders at a collection point, record human inspection and confirm accepted delivery weight. It implements the workflow from the Round 1 pitch.

## Quick start (Windows)

1. Extract **HarvestRelay_AI.zip** and open the extracted **HarvestRelay_AI** folder in VS Code.
2. Make sure Python 3.10+ is installed and on PATH.
3. Double-click **start.bat**. It creates a virtual environment, installs FastAPI and Uvicorn, and starts the local backend.
4. Open **http://127.0.0.1:8000** in Chrome or Edge. Leave the terminal running.
5. Use **Explore sample accounts** to enter the farmer, buyer, processor or FPO workspace.

Manual commands in the VS Code terminal, inside the extracted folder:

    python -m venv .venv
    .venv\Scripts\python.exe -m pip install -r requirements.txt
    .venv\Scripts\python.exe run.py

On macOS/Linux, run:

    bash start.sh

Dependencies require internet on first installation; the app's UI, fonts, image, local matching, transcript parser and SQLite storage do not require an external CDN. Browser speech recognition/playback availability depends on browser and OS services. The browser may ask for microphone permission. Type the description when speech is unavailable.

## Demo accounts

All sample accounts use password **Harvest2026!**. Quick account switches are available in demo mode.

| Role | Email |
|---|---|
| Farmer (Anita Devi) | farmer@harvestrelay.in |
| Retail buyer | buyer@harvestrelay.in |
| Food processor | processor@harvestrelay.in |
| FPO operator | fpo@harvestrelay.in |
| Market buyer | sunrise@harvestrelay.in |

These are fictional prototype accounts. Do not use this password for a real account or expose this demonstration publicly.

## Jury demonstration: 120 kg tomatoes

1. Sign into the **farmer** workspace. The first-run dataset includes 120 kg tomatoes, an available retailer and processor, and a delayed market buyer.
2. Open **My harvest lots** → Tomatoes → **Find matches**. The algorithm ranks feasible offers by urgency (45%), estimated net payout (30%) and distance efficiency (25%). The late buyer is excluded.
3. Review the estimated split: retailer 80 kg at ₹14/kg and processor 40 kg at ₹8/kg; gross ₹1,440, estimated pickup fee ₹200, net ₹1,240. These figures apply to the seeded starting data.
4. **Reserve allocation.** Available demand capacity decreases transactionally in SQLite, and the two pending orders are visible to their buyers.
5. Switch to **Retail buyer** → Incoming offers → Accept. Switch to **Food processor** and accept its allocation.
6. Switch to **FPO operator** → Collection queue. Select both buyer-accepted orders (same collection point) → Create pooled run.
7. In Collection runs, select **Inspect & collect** for each order; record the actual human inspection result and notes.
8. Select **Confirm delivery** for each, enter the buyer-confirmed accepted weight and notes.
9. Open **Impact ledger**. Only confirmed delivered weight increases the delivery count, the run completes, receipts appear and CSV export works.
10. Switch back to Farmer. The lot is delivered and the estimated payout updates.

For a new lot use **New harvest**. Speak or type, for example, “I have 120 kg tomatoes, pickup within 6 hours” or “मेरे पास 120 किलो टमाटर हैं, 6 घंटे में पिकअप.” Extract details, review the editable form, publish, and find matches. Read back can speak the selected weight/crop/hours via browser synthesis. Voice services are not guaranteed on every browser.

To try the demo again on clean seed data, stop the server and delete the local *data/harvestrelay.db* **only if you no longer need its records**. Restart the server to recreate the sample database with fresh relative deadlines. Alternatively, set HARVEST_DB to another database file.

## Features

- Separate farmer, buyer and FPO role-based interfaces; registration for farmer/buyer, login and logout.
- Farmer voice/text intake with Hindi and English numerical slot extraction, editable fields and speech readback.
- Demand publishing, price/capacity, estimated pickup time and distance, pause/resume.
- Feasible-offer screening, weighted matching, capacity splitting, fee estimates and order reservation.
- Buyer acceptance/rejection; rejection or cancellation restores reserved capacity.
- FPO pooled runs from one collection point, release uncollected orders, manual inspection, pickup and actual delivery confirmation.
- Persistent SQLite data, receipt identifiers, activity trail, live role-scoped metrics and receipt CSV export.
- Responsive CSS, local fonts and an original generated agricultural concept illustration.
- Password hashing (PBKDF2 with unique salts), hashed session tokens, HTTP-only cookie, server-side role/ownership checks, parameterized SQL and request validation.
- FastAPI interactive API reference at http://127.0.0.1:8000/docs while the server is running.

## Technology stack & project structure

    HarvestRelay_AI/
    ├── app.py                     # FastAPI endpoints, matching, auth and SQLite
    ├── run.py                     # Local Uvicorn launcher
    ├── requirements.txt          # Runtime dependencies
    ├── requirements-dev.txt      # Test dependencies
    ├── start.bat / start.sh       # Windows or macOS/Linux launcher
    ├── static/
    │   ├── index.html             # Application shell
    │   ├── style.css              # Responsive dashboard theme
    │   ├── app.js                 # Role-specific UI and API client
    │   └── assets/                # Concept image and licensed local fonts
    └── tests/
        └── test_workflow.py       # Repeatable backend integration tests

The runtime database is created in *data/harvestrelay.db* on first startup. No private data or credentials from your machine are bundled. The seed is generated locally. The API and frontend are served by the same origin.

## Matching algorithm

1. Get the lot's unallocated quantity and remaining farmer-reported pickup time.
2. Filter active demand to the same crop, positive available capacity and an estimated pickup ETA below the deadline. Exclude offers whose price does not cover the estimated per-kilogram collection fee.
3. Rank each feasible buyer with score = 0.45 × urgency + 0.30 × relative net payout + 0.25 × distance efficiency (each input scaled 0–1).
4. Allocate highest scores first, bounded by buyer capacity and available lot quantity.
5. Recompute inside a write transaction when reserving. Buyer must accept, and the FPO must inspect and confirm collection/delivery. The model does not certify food safety.
6. Restore unused/rejected capacity, retain the receipt and update metrics only with accepted delivered kg.

The demo collection cost is ₹200/120 kg, prorated by allocated weight. It is not a live freight quote. Actual delivery weight and estimated charges are logged. A route is a grouping and distance-ordered list of destinations, not real geographic routing.

## Tests

Install test dependencies and run:

    python -m pip install -r requirements-dev.txt
    python -m unittest discover -s tests -v

The tests isolate their own temporary database. They verify registration, protected APIs, session logout, Hindi transcript extraction, tomato allocation, capacity reservation, buyer-specific acceptance, pooling, required inspection, invalid weight rejection, verified receipts, completed status and rejection release. API/static asset smoke tests and JavaScript syntax / role-page markup checks were also performed in the creation workspace. A full visual browser test was not possible there because the Chromium executable was unavailable.

## Scope and limitations

This is a local hackathon MVP, not a production marketplace. The matching engine is explainable deterministic optimization; speech-to-text and optional text-to-speech use browser facilities, and the fallback is a local rule-based transcript parser. No live route or payment API, trained shelf-life model, external LLM, geolocation verification, guaranteed offline speech recognition, or real partner data is included. The seed contains fictional demand, distance and prices, and delivery records are operator-entered rather than independently verified. A confirmed delivery is not automatically proof of avoided food waste. Pilot targets from the pitch are hypotheses, not validated outcomes.

For a real deployment, disable demo mode (HARVEST_DEMO=0) **using a fresh database**, configure the FPO account through HARVEST_ADMIN_EMAIL and HARVEST_ADMIN_PASSWORD (minimum 10 characters), use HTTPS and HARVEST_HTTPS=1, add rate limiting, audit controls, real identity/consent, backup and monitoring, partner onboarding, and applicable produce handling procedures. Production multi-tenant FPO boundaries, reliable routing/payment integrations and independently verified impact require additional development. Do not deploy the demo database to the public internet.

## Reset / help

- If port 8000 is in use, choose another port manually: python -m uvicorn app:app --host 127.0.0.1 --port 8001 and open that address.
- Open the local server URL, **not** index.html directly.
- If a seed lot has expired, publish a fresh lot or reset the sample database with the server stopped.
- If voice permission is denied, type a description and use Extract details.
