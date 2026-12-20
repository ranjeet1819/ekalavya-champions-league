EKALAVYA CHAMPIONS LEAGUE — UPGRADED WEBSITE

FILES
- index.html: Public homepage, login modal, admin/student portal shells.
- style.css: Responsive navy/gold visual system and portal styles.
- app.js: Existing ECL event/team/schedule/scoring/attendance/criteria/backup features plus student accounts, notices, gallery, certificates, public leaderboard and student portal.
- Code.gs: Google Apps Script JSON state storage, compatible with the original ECL data sync.

LOCAL TEST
1. Keep all four files in one folder.
2. Open index.html in a modern browser, or publish the folder to GitHub Pages.
3. Demo admin login: ID admin | Password ECL@Admin2027
4. After admin login, open Student Accounts to create student IDs and passwords.
5. Student self-registration is disabled.

GOOGLE SHEETS SYNC
1. Create a Google Sheet.
2. Extensions > Apps Script. Paste Code.gs.
3. Replace ACCESS_KEY with a long random secret and save.
4. Run setupSheet() once and authorize it.
5. Deploy > New deployment > Web app; Execute as Me; choose access setting appropriate to your organisation.
6. Copy /exec URL into Admin > Settings & Backup and enter the same access key.
7. Click Connect & Upload. Use Download from Sheet / Sync to retrieve the saved state.

IMPORTANT SECURITY LIMITATION
This is a front-end/local-first starter with legacy JSONP Google Sheets sync. The demo admin credential is in app.js, student passwords are stored in the browser-side JSON state, and the shared Sheets key is sent by browser requests. This is NOT secure authentication and must not be used for real sensitive student information or public production access. Before using real student accounts publicly, replace the demo login and JSONP sync with Firebase Authentication (or another server-side identity provider), Firestore/secure API rules, hashed credentials, role-based access, and HTTPS. Do not publish real student phone numbers or private information. Use guardian consent before publishing student photos/videos.

DATA PRESERVATION
The app.js keeps the original teams/events/schedule/marks/attendance/rules/criteria data shape and reads existing localStorage key eclDB. Existing data in the same browser is merged with new default fields rather than intentionally reset. Download a JSON backup before switching versions.
