
/* ============================================================
   EKALAVYA CHAMPIONS LEAGUE
   Frontend Application | Version 3.0
   Backend: Google Apps Script + Google Sheets
   No Firebase | No local database
============================================================ */

"use strict";

/* ============================================================
   1. CONFIGURATION
============================================================ */

const CONFIG = window.ECL_CONFIG || {};

const BRIDGE_URL = CONFIG.BRIDGE_URL || "";
const WEBSITE_ORIGIN = CONFIG.WEBSITE_ORIGIN || location.origin;

const SESSION_KEY = "ECL_SESSION_TOKEN";

let currentUser = null;
let currentToken = sessionStorage.getItem(SESSION_KEY) || "";
let db = {};
let users = [];
let activeTab = "dashboard";
let bridgeReady = false;
let requestCounter = 0;

const pendingRequests = new Map();

/* ============================================================
   2. DEFAULT DATA
============================================================ */

const defaultState = {
  teams: [
    { id: 1, name: "Agni", color: "#e85b42", members: [] },
    { id: 2, name: "Aakash", color: "#3186d8", members: [] },
    { id: 3, name: "Garud", color: "#15966a", members: [] },
    { id: 4, name: "Vajra", color: "#9b62cf", members: [] },
    { id: 5, name: "Chandra", color: "#d3a72f", members: [] },
    { id: 6, name: "Singh", color: "#db7a34", members: [] }
  ],

  events: [
    { id: 1, name: "Food Competition", date: "2026-12-25", max: 100, status: "upcoming", description: "Food and cooking competition" },
    { id: 2, name: "Sports Championship", date: "2027-01-05", max: 100, status: "upcoming", description: "Sports and athletic activities" },
    { id: 3, name: "Science Project Exhibition", date: "2027-01-20", max: 100, status: "upcoming", description: "Science and innovation projects" },
    { id: 4, name: "Cultural Event", date: "2027-02-01", max: 100, status: "upcoming", description: "Cultural and creative performances" },
    { id: 5, name: "Saraswati Puja & Grand Finale", date: "2027-02-11", max: 100, status: "upcoming", description: "Grand finale and prize distribution" }
  ],

  schedule: [],
  marks: [],
  attendance: [],
  rules: [],
  criteria: {},
  notices: [],
  gallery: [],
  certificates: []
};

/* ============================================================
   3. BASIC HELPERS
============================================================ */

function $(id) {
  return document.getElementById(id);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function formatDate(value) {
  if (!value) return "Not scheduled";

  const date = new Date(value + (String(value).length === 10 ? "T00:00:00" : ""));

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function toast(message, type = "success") {
  let element = $("eclToast");

  if (!element) {
    element = document.createElement("div");
    element.id = "eclToast";
    document.body.appendChild(element);
  }

  element.className = "ecl-toast " + type;
  element.textContent = message;

  Object.assign(element.style, {
    position: "fixed",
    right: "18px",
    bottom: "18px",
    zIndex: "2000",
    maxWidth: "min(400px,90vw)",
    padding: "13px 18px",
    borderRadius: "10px",
    color: "#fff",
    background: type === "error" ? "#c93e4a" :
                type === "warning" ? "#b87913" : "#137b57",
    boxShadow: "0 8px 25px rgba(0,0,0,.18)",
    fontSize: "13px",
    fontWeight: "700"
  });

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.remove(), 3500);
}

function setSyncStatus(message, status = "") {
  ["sync", "portalSync"].forEach(id => {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.className = "sync-status " + status;
  });
}

function normalizeState(state) {
  const result = Object.assign(clone(defaultState), state || {});

  [
    "teams",
    "events",
    "schedule",
    "marks",
    "attendance",
    "rules",
    "notices",
    "gallery",
    "certificates"
  ].forEach(key => {
    if (!Array.isArray(result[key])) {
      result[key] = [];
    }
  });

  if (!result.criteria || typeof result.criteria !== "object") {
    result.criteria = {};
  }

  return result;
}

/* ============================================================
   4. GOOGLE APPS SCRIPT BRIDGE
============================================================ */

function initializeBridge() {
  const iframe = $("eclBridge");

  if (!iframe || !BRIDGE_URL || BRIDGE_URL.includes("PASTE_YOUR")) {
    setSyncStatus("Backend URL missing", "offline");
    console.error("Please configure BRIDGE_URL in index.html");
    return;
  }

  if (iframe.src !== BRIDGE_URL) {
    iframe.src = BRIDGE_URL;
  }

  setSyncStatus("Connecting...", "loading");
}

window.addEventListener("message", event => {
  const iframe = $("eclBridge");

  if (!iframe || event.source !== iframe.contentWindow) return;

  const originAllowed =
    event.origin === "https://script.google.com" ||
    event.origin.endsWith(".googleusercontent.com");

  if (!originAllowed) return;

  const message = event.data || {};

  if (message.type === "ECL_BRIDGE_READY") {
    bridgeReady = true;
    setSyncStatus("Connected", "");
    return;
  }

  if (message.type === "ECL_RESPONSE") {
    const pending = pendingRequests.get(message.requestId);
    if (!pending) return;

    clearTimeout(pending.timer);
    pendingRequests.delete(message.requestId);

    pending.resolve(message.result);
  }
});

function waitForBridge(timeout = 15000) {
  return new Promise((resolve, reject) => {
    if (bridgeReady) {
      resolve();
      return;
    }

    const started = Date.now();

    const check = () => {
      if (bridgeReady) {
        resolve();
        return;
      }

      if (Date.now() - started > timeout) {
        reject(new Error("Google Sheets connection timed out. Check Apps Script deployment."));
        return;
      }

      setTimeout(check, 250);
    };

    check();
  });
}

async function eclRequest(payload) {
  if (!BRIDGE_URL || BRIDGE_URL.includes("PASTE_YOUR")) {
    throw new Error("Apps Script Web App URL is not configured.");
  }

  await waitForBridge();

  const iframe = $("eclBridge");

  if (!iframe || !iframe.contentWindow) {
    throw new Error("Backend connection is not available.");
  }

  const requestId = "ecl_" + (++requestCounter) + "_" + Date.now();

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error("Server response timeout. Please try again."));
    }, 25000);

    pendingRequests.set(requestId, { resolve, reject, timer });

    iframe.contentWindow.postMessage({
      type: "ECL_REQUEST",
      requestId,
      payload
    }, "*");
  }).then(result => {
    if (!result || result.ok !== true) {
      throw new Error(result?.error || "Server request failed.");
    }

    return result.data;
  });
}

/* ============================================================
   5. BACKEND DATA
============================================================ */

async function getPublicData() {
  try {
    setSyncStatus("Loading...", "loading");

    const data = await eclRequest({
      action: "getPublicState"
    });

    db = normalizeState(data);

    renderPublic();

    setSyncStatus("Live data", "");

  } catch (error) {
    console.error(error);
    setSyncStatus("Connection error", "offline");

    renderPublic();

    console.warn("Public data could not be loaded:", error.message);
  }
}

async function loadPortalData() {
  if (!currentToken) {
    throw new Error("Please login first.");
  }

  const data = await eclRequest({
    action: "getState",
    token: currentToken
  });

  db = normalizeState(data);

  if (currentUser?.role === "admin") {
    try {
      users = safeArray(await eclRequest({
        action: "listUsers",
        token: currentToken
      }));
    } catch (error) {
      console.error("User list error:", error);
      users = [];
    }
  }

  return db;
}

async function save() {
  if (!currentUser || currentUser.role !== "admin") {
    toast("Only admin can save changes.", "error");
    return false;
  }

  try {
    setSyncStatus("Saving...", "loading");

    await eclRequest({
      action: "saveState",
      token: currentToken,
      state: db
    });

    setSyncStatus("Saved", "");
    return true;

  } catch (error) {
    console.error(error);
    setSyncStatus("Save failed", "offline");
    toast(error.message, "error");
    return false;
  }
}

async function refreshSheet() {
  try {
    if (currentUser) {
      await loadPortalData();
      renderPortal();
      toast("Data refreshed successfully.");
    } else {
      await getPublicData();
      toast("Public data refreshed.");
    }
  } catch (error) {
    toast(error.message, "error");
  }
}

/* ============================================================
   6. LOGIN / LOGOUT
============================================================ */

function openLogin() {
  const modal = $("loginModal");
  if (modal) modal.classList.remove("hidden");

  if ($("loginId")) $("loginId").focus();
}

function closeLogin() {
  $("loginModal")?.classList.add("hidden");
  if ($("loginError")) $("loginError").textContent = "";
}

async function login(event) {
  if (event) event.preventDefault();

  const id = $("loginId")?.value.trim() || "";
  const password = $("loginPass")?.value || "";
  const errorBox = $("loginError");
  const button = $("loginSubmit");

  if (!id || !password) {
    if (errorBox) errorBox.textContent = "Enter your login ID and password.";
    return;
  }

  if (button) {
    button.disabled = true;
    button.textContent = "Signing in...";
  }

  if (errorBox) errorBox.textContent = "";

  try {
    const result = await eclRequest({
      action: "login",
      id,
      password
    });

    if (!result?.token || !result?.user) {
      throw new Error("Invalid login response.");
    }

    currentToken = result.token;
    currentUser = result.user;

    sessionStorage.setItem(SESSION_KEY, currentToken);

    closeLogin();

    if ($("loginPass")) $("loginPass").value = "";

    await loadPortalData();

    showPortal();

    toast("Welcome, " + (currentUser.name || currentUser.id) + "!");

  } catch (error) {
    console.error(error);

    if (errorBox) {
      errorBox.textContent = error.message || "Login failed.";
    }

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Login to ECL";
    }
  }
}

async function logout() {
  try {
    if (currentToken) {
      await eclRequest({
        action: "logout",
        token: currentToken
      });
    }
  } catch (error) {
    console.warn("Logout request:", error.message);
  }

  currentToken = "";
  currentUser = null;
  users = [];

  sessionStorage.removeItem(SESSION_KEY);

  $("portal")?.classList.add("hidden");
  $("publicSite")?.classList.remove("hidden");

  await getPublicData();

  toast("Logged out successfully.");
}

/* ============================================================
   7. PORTAL NAVIGATION
============================================================ */

const adminNavigation = [
  ["dashboard", "📊 Dashboard"],
  ["events", "🏆 Events"],
  ["teams", "🛡️ Teams"],
  ["students", "🎓 Students"],
  ["schedule", "📅 Schedule"],
  ["scores", "⭐ Scores"],
  ["attendance", "☑️ Attendance"],
  ["rules", "📋 Rules & Criteria"],
  ["notices", "📢 Notices"],
  ["galleryAdmin", "🖼️ Gallery"],
  ["certificates", "📜 Certificates"],
  ["settings", "⚙️ Settings"]
];

const studentNavigation = [
  ["myprofile", "👤 My Profile"],
  ["myschedule", "📅 My Schedule"],
  ["myresults", "🏆 My Results"],
  ["mynotices", "📢 Notices"],
  ["mycertificates", "📜 Certificates"]
];

function buildNav() {
  const nav = $("portalNav");
  if (!nav) return;

  const items = currentUser?.role === "admin"
    ? adminNavigation
    : studentNavigation;

  nav.innerHTML = items.map(([key, label]) => `
    <button
      type="button"
      class="${activeTab === key ? "active" : ""}"
      onclick="goTab('${key}')">
      ${label}
    </button>
  `).join("");
}

function goTab(tab) {
  const items = currentUser?.role === "admin"
    ? adminNavigation
    : studentNavigation;

  if (!items.some(item => item[0] === tab)) {
    toast("You are not authorized to open this page.", "error");
    return;
  }

  activeTab = tab;
  buildNav();
  renderPortal();
}

function showPortal() {
  $("publicSite")?.classList.add("hidden");
  $("portal")?.classList.remove("hidden");

  if ($("portalUserName")) {
    $("portalUserName").textContent = currentUser?.name || currentUser?.id || "User";
  }

  if ($("portalUserId")) {
    $("portalUserId").textContent =
      (currentUser?.role || "student").toUpperCase();
  }

  activeTab = currentUser?.role === "admin" ? "dashboard" : "myprofile";

  buildNav();
  renderPortal();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderPortal() {
  const titles = {
    dashboard: "Admin Dashboard",
    events: "Event Management",
    teams: "Team Management",
    students: "Student Management",
    schedule: "Event Schedule",
    scores: "Score Management",
    attendance: "Attendance",
    rules: "Rules & Criteria",
    notices: "Notice Management",
    galleryAdmin: "Gallery Management",
    certificates: "Certificates",
    settings: "Settings",
    myprofile: "My Profile",
    myschedule: "My Schedule",
    myresults: "My Results",
    mynotices: "Notices",
    mycertificates: "My Certificates"
  };

  if ($("portalTitle")) {
    $("portalTitle").textContent = titles[activeTab] || "ECL Portal";
  }

  const content = $("portalContent");
  if (!content) return;

  const viewFunctions = {
    dashboard: viewDashboard,
    events: viewEvents,
    teams: viewTeams,
    students: viewStudents,
    schedule: viewSchedule,
    scores: viewScores,
    attendance: viewAttendance,
    rules: viewRules,
    notices: viewNotices,
    galleryAdmin: viewGallery,
    certificates: viewCertificates,
    settings: viewSettings,
    myprofile: viewMyProfile,
    myschedule: viewMySchedule,
    myresults: viewMyResults,
    mynotices: viewMyNotices,
    mycertificates: viewMyCertificates
  };

  content.innerHTML = viewFunctions[activeTab]
    ? viewFunctions[activeTab]()
    : emptyState("Page not found");

  observeReveals(content);
}

/* ============================================================
   8. DATA HELPERS
============================================================ */

function teamById(id) {
  return db.teams.find(team => String(team.id) === String(id));
}

function eventById(id) {
  return db.events.find(event => String(event.id) === String(id));
}

function teamName(id) {
  return teamById(id)?.name || "Unassigned";
}

function eventName(id) {
  return eventById(id)?.name || "Unknown event";
}

function allStudents() {
  return users.filter(user => user.role === "student");
}

function studentCount() {
  return allStudents().length;
}

function overallScores() {
  const totals = {};

  db.teams.forEach(team => {
    totals[team.id] = 0;
  });

  db.marks.forEach(mark => {
    const teamId = mark.teamId;

    if (teamId !== undefined && totals[teamId] !== undefined) {
      totals[teamId] += Number(mark.score || 0);
    }
  });

  return Object.entries(totals)
    .map(([id, score]) => ({
      team: teamById(id),
      score
    }))
    .filter(item => item.team)
    .sort((a, b) => b.score - a.score);
}

function leaderTable() {
  const rows = overallScores();

  if (!rows.length) return emptyState("No scores available yet.");

  return `
    <div class="table-wrap">
      <table class="rank-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Team</th>
            <th>Total Points</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((item, index) => `
            <tr>
              <td class="${index === 0 ? "rank-first" : "rank-number"}">
                ${index + 1}
              </td>
              <td><strong>${esc(item.team.name)}</strong></td>
              <td><strong>${item.score}</strong></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function emptyState(message) {
  return `
    <div class="empty-state">
      <strong>Nothing to display</strong>
      ${esc(message)}
    </div>
  `;
}

function card(title, content) {
  return `
    <section class="card reveal">
      <h3 style="color:var(--navy);margin-bottom:15px">
        ${esc(title)}
      </h3>
      ${content}
    </section>
  `;
}

function inputField(label, name, value = "", type = "text", extra = "") {
  return `
    <div class="form-group">
      <label>${esc(label)}</label>
      <input
        type="${esc(type)}"
        name="${esc(name)}"
        value="${esc(value)}"
        ${extra}>
    </div>
  `;
}

function selectField(label, name, options, selected = "") {
  return `
    <div class="form-group">
      <label>${esc(label)}</label>
      <select name="${esc(name)}">
        ${options.map(option => `
          <option value="${esc(option.value)}"
            ${String(option.value) === String(selected) ? "selected" : ""}>
            ${esc(option.label)}
          </option>
        `).join("")}
      </select>
    </div>
  `;
}

function teamOptions(selected = "") {
  return db.teams.map(team => ({
    value: team.id,
    label: team.name
  }));
}

function eventOptions(selected = "") {
  return db.events.map(event => ({
    value: event.id,
    label: event.name
  }));
}

/* ============================================================
   9. ADMIN DASHBOARD
============================================================ */

function viewDashboard() {
  const scores = overallScores();
  const upcoming = db.events.filter(event =>
    !event.date || event.date >= today()
  ).slice(0, 5);

  return `
    <div class="stat-grid">
      <div class="stat-card reveal">
        <span>Total Teams</span>
        <strong>${db.teams.length}</strong>
      </div>

      <div class="stat-card reveal">
        <span>Total Students</span>
        <strong>${studentCount()}</strong>
      </div>

      <div class="stat-card reveal">
        <span>Total Events</span>
        <strong>${db.events.length}</strong>
      </div>

      <div class="stat-card reveal">
        <span>Score Entries</span>
        <strong>${db.marks.length}</strong>
      </div>
    </div>

    <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr));gap:18px">
      ${card("🏆 Team Leaderboard", leaderTable())}

      ${card("📅 Upcoming Events", upcoming.length ? `
        ${upcoming.map(event => `
          <div style="padding:12px 0;border-bottom:1px solid var(--line)">
            <strong>${esc(event.name)}</strong>
            <div style="font-size:11px;color:var(--muted)">
              ${formatDate(event.date)}
            </div>
          </div>
        `).join("")}
      ` : emptyState("No upcoming events."))}
    </div>
  `;
}

/* ============================================================
   10. EVENTS MANAGEMENT
============================================================ */

function viewEvents() {
  return `
    ${card("➕ Add New Event", `
      <form onsubmit="saveEventForm(event)" class="form-grid">
        ${inputField("Event Name", "name")}
        ${inputField("Event Date", "date", "", "date")}
        ${inputField("Maximum Marks", "max", "100", "number")}
        ${selectField("Status", "status", [
          { value: "upcoming", label: "Upcoming" },
          { value: "ongoing", label: "Ongoing" },
          { value: "completed", label: "Completed" }
        ])}
        <div class="form-group" style="grid-column:1/-1">
          <label>Description</label>
          <textarea name="description"></textarea>
        </div>
        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Add Event</button>
        </div>
      </form>
    `)}

    ${card("📅 All Events", db.events.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Date</th>
              <th>Maximum</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${db.events.map(event => `
              <tr>
                <td><strong>${esc(event.name)}</strong></td>
                <td>${formatDate(event.date)}</td>
                <td>${Number(event.max || 0)}</td>
                <td><span class="badge">${esc(event.status || "upcoming")}</span></td>
                <td>
                  <button class="btn btn-danger btn-sm"
                    onclick="deleteEvent('${esc(event.id)}')">Delete</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : emptyState("No events added yet."))}
  `;
}

async function saveEventForm(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  const name = String(form.get("name") || "").trim();

  if (!name) {
    toast("Event name is required.", "error");
    return;
  }

  db.events.push({
    id: uid(),
    name,
    date: String(form.get("date") || ""),
    max: Number(form.get("max") || 100),
    status: String(form.get("status") || "upcoming"),
    description: String(form.get("description") || "")
  });

  if (await save()) {
    renderPortal();
    toast("Event added successfully.");
  }
}

async function deleteEvent(id) {
  if (!confirm("Delete this event?")) return;

  db.events = db.events.filter(event => String(event.id) !== String(id));

  if (await save()) {
    renderPortal();
    toast("Event deleted.");
  }
}

/* ============================================================
   11. TEAMS MANAGEMENT
============================================================ */

function viewTeams() {
  return `
    ${card("🛡️ Teams", `
      <div class="form-grid">
        ${db.teams.map(team => `
          <div class="form-group">
            <label>Team ${esc(team.id)} Name</label>
            <input
              id="team_${esc(team.id)}"
              value="${esc(team.name)}">
          </div>
        `).join("")}
      </div>

      <div class="form-actions">
        <button class="btn btn-primary" onclick="saveTeamCards()">
          Save Team Names
        </button>
      </div>
    `)}

    <div class="teams-grid" style="margin-top:20px">
      ${db.teams.map(team => `
        <div class="team-card">
          <div class="team-icon">${esc(team.name.slice(0, 1))}</div>
          <h3>${esc(team.name)}</h3>
          <p>
            ${allStudents().filter(user =>
              String(user.teamId) === String(team.id)
            ).length} registered students
          </p>
        </div>
      `).join("")}
    </div>
  `;
}

async function saveTeamCards() {
  db.teams.forEach(team => {
    const input = $("team_" + team.id);
    if (input) team.name = input.value.trim() || team.name;
  });

  if (await save()) {
    renderPortal();
    renderPublic();
    toast("Teams updated.");
  }
}

/* ============================================================
   12. STUDENT MANAGEMENT
============================================================ */

function viewStudents() {
  return `
    ${card("➕ Create Student Account", `
      <form class="form-grid" onsubmit="createStudent(event)">
        ${inputField("Student Name", "name")}
        ${inputField("Login ID", "id")}
        ${inputField("Password (minimum 8 characters)", "password", "", "password", 'minlength="8"')}
        ${inputField("Phone Number", "phone", "", "tel")}
        ${selectField("Team", "teamId", [
          { value: "", label: "Select Team" },
          ...teamOptions()
        ])}

        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Create Student</button>
        </div>
      </form>
    `)}

    ${card("🎓 Registered Students", users.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Login ID</th>
              <th>Team</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${allStudents().map(user => `
              <tr>
                <td>${esc(user.name || "-")}</td>
                <td>${esc(user.id || "-")}</td>
                <td>${esc(teamName(user.teamId))}</td>
                <td>
                  <span class="badge ${user.active === false ? "badge-danger" : "badge-success"}">
                    ${user.active === false ? "Disabled" : "Active"}
                  </span>
                </td>
                <td>
                  <button class="btn btn-sm btn-outline"
                    onclick="toggleStudent('${esc(user.id)}',${user.active === false ? "true" : "false"})">
                    ${user.active === false ? "Enable" : "Disable"}
                  </button>
                  <button class="btn btn-sm btn-danger"
                    onclick="deleteStudent('${esc(user.id)}')">
                    Delete
                  </button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : emptyState("No student accounts found."))}
  `;
}

async function createStudent(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  const user = {
    name: String(form.get("name") || "").trim(),
    id: String(form.get("id") || "").trim(),
    password: String(form.get("password") || ""),
    phone: String(form.get("phone") || "").trim(),
    teamId: String(form.get("teamId") || ""),
    role: "student"
  };

  if (!user.name || !user.id || user.password.length < 8) {
    toast("Enter valid details. Password must be at least 8 characters.", "error");
    return;
  }

  try {
    await eclRequest({
      action: "createUser",
      token: currentToken,
      user
    });

    await loadPortalData();
    renderPortal();

    toast("Student account created successfully.");

  } catch (error) {
    toast(error.message, "error");
  }
}

async function toggleStudent(id, active) {
  try {
    await eclRequest({
      action: "updateUser",
      token: currentToken,
      user: {
        id,
        active: Boolean(active)
      }
    });

    await loadPortalData();
    renderPortal();

    toast("Student account updated.");

  } catch (error) {
    toast(error.message, "error");
  }
}

async function deleteStudent(id) {
  if (!confirm("Permanently delete this student account?")) return;

  try {
    await eclRequest({
      action: "deleteUser",
      token: currentToken,
      id
    });

    await loadPortalData();
    renderPortal();

    toast("Student account deleted.");

  } catch (error) {
    toast(error.message, "error");
  }
}

/* ============================================================
   13. SCHEDULE MANAGEMENT
============================================================ */

function viewSchedule() {
  return `
    ${card("➕ Add Schedule", `
      <form class="form-grid" onsubmit="addScheduleRow(event)">
        ${selectField("Event", "eventId", eventOptions())}
        ${inputField("Date", "date", "", "date")}
        ${inputField("Start Time", "startTime", "", "time")}
        ${inputField("End Time", "endTime", "", "time")}
        ${inputField("Venue", "venue")}
        ${inputField("Activity", "activity")}

        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Add Schedule</button>
        </div>
      </form>
    `)}

    ${card("📅 Schedule List", db.schedule.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Date</th>
              <th>Time</th>
              <th>Activity</th>
              <th>Venue</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${db.schedule.map(row => `
              <tr>
                <td>${esc(eventName(row.eventId))}</td>
                <td>${formatDate(row.date)}</td>
                <td>${esc(row.startTime || "")} - ${esc(row.endTime || "")}</td>
                <td>${esc(row.activity || "")}</td>
                <td>${esc(row.venue || "")}</td>
                <td>
                  <button class="btn btn-danger btn-sm"
                    onclick="deleteScheduleRow('${esc(row.id)}')">Delete</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : emptyState("No schedule entries yet."))}
  `;
}

async function addScheduleRow(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  db.schedule.push({
    id: uid(),
    eventId: String(form.get("eventId") || ""),
    date: String(form.get("date") || ""),
    startTime: String(form.get("startTime") || ""),
    endTime: String(form.get("endTime") || ""),
    venue: String(form.get("venue") || ""),
    activity: String(form.get("activity") || "")
  });

  if (await save()) {
    renderPortal();
    toast("Schedule added.");
  }
}

async function deleteScheduleRow(id) {
  if (!confirm("Delete this schedule entry?")) return;

  db.schedule = db.schedule.filter(row => String(row.id) !== String(id));

  if (await save()) {
    renderPortal();
    toast("Schedule deleted.");
  }
}

/* ============================================================
   14. SCORES / JUDGING
============================================================ */

function viewScores() {
  return `
    ${card("⭐ Enter Event Score", `
      <form class="form-grid" onsubmit="addScore(event)">
        ${selectField("Event", "eventId", eventOptions())}
        ${selectField("Team", "teamId", teamOptions())}
        ${inputField("Score", "score", "", "number", 'min="0" step="0.5"')}
        ${inputField("Remarks", "remarks")}

        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Save Score</button>
        </div>
      </form>
    `)}

    ${card("📊 Score Records", db.marks.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Team</th>
              <th>Score</th>
              <th>Remarks</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${db.marks.map(mark => `
              <tr>
                <td>${esc(eventName(mark.eventId))}</td>
                <td>${esc(teamName(mark.teamId))}</td>
                <td><strong>${Number(mark.score || 0)}</strong></td>
                <td>${esc(mark.remarks || "-")}</td>
                <td>
                  <button class="btn btn-danger btn-sm"
                    onclick="deleteScore('${esc(mark.id)}')">Delete</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : emptyState("No scores have been entered."))}
  `;
}

async function addScore(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  const eventId = String(form.get("eventId") || "");
  const teamId = String(form.get("teamId") || "");
  const score = Number(form.get("score"));

  const selectedEvent = eventById(eventId);

  if (!selectedEvent || !teamById(teamId) || !Number.isFinite(score) || score < 0) {
    toast("Enter valid score details.", "error");
    return;
  }

  if (score > Number(selectedEvent.max || 100)) {
    toast("Score cannot exceed maximum marks for this event.", "error");
    return;
  }

  db.marks.push({
    id: uid(),
    eventId,
    teamId,
    score,
    remarks: String(form.get("remarks") || ""),
    date: today()
  });

  if (await save()) {
    renderPortal();
    renderPublic();
    toast("Score saved.");
  }
}

async function deleteScore(id) {
  if (!confirm("Delete this score entry?")) return;

  db.marks = db.marks.filter(mark => String(mark.id) !== String(id));

  if (await save()) {
    renderPortal();
    renderPublic();
    toast("Score deleted.");
  }
}

/* ============================================================
   15. ATTENDANCE
============================================================ */

function viewAttendance() {
  const students = allStudents();

  return `
    ${card("☑️ Mark Attendance", students.length ? `
      <form onsubmit="saveAttendanceRows(event)">
        ${inputField("Attendance Date", "attendanceDate", today(), "date")}

        <div class="table-wrap" style="margin-top:15px">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Team</th>
                <th>Present</th>
              </tr>
            </thead>
            <tbody>
              ${students.map(student => `
                <tr>
                  <td>${esc(student.name || student.id)}</td>
                  <td>${esc(teamName(student.teamId))}</td>
                  <td>
                    <input
                      type="checkbox"
                      name="present"
                      value="${esc(student.id)}"
                      checked>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>

        <div class="form-actions">
          <button class="btn btn-primary" type="submit">Save Attendance</button>
        </div>
      </form>
    ` : emptyState("Create student accounts before marking attendance."))}

    ${card("📋 Attendance History", db.attendance.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Student ID</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${db.attendance.map(row => `
              <tr>
                <td>${formatDate(row.date)}</td>
                <td>${esc(row.studentId || "")}</td>
                <td>
                  <span class="badge ${row.present ? "badge-success" : "badge-danger"}">
                    ${row.present ? "Present" : "Absent"}
                  </span>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : emptyState("No attendance records yet."))}
  `;
}

async function saveAttendanceRows(event) {
  event.preventDefault();

  const form = event.target;
  const date = form.querySelector('[name="attendanceDate"]').value;

  if (!date) {
    toast("Select attendance date.", "error");
    return;
  }

  const checked = new Set(
    [...form.querySelectorAll('[name="present"]:checked')]
      .map(input => input.value)
  );

  allStudents().forEach(student => {
    db.attendance.push({
      id: uid(),
      date,
      studentId: student.id,
      teamId: student.teamId || "",
      present: checked.has(String(student.id))
    });
  });

  if (await save()) {
    renderPortal();
    toast("Attendance saved.");
  }
}

/* ============================================================
   16. RULES AND CRITERIA
============================================================ */

function viewRules() {
  return `
    ${card("➕ Add Rule", `
      <form class="form-grid" onsubmit="addRule(event)">
        ${inputField("Rule Title", "title")}
        <div class="form-group">
          <label>Rule Details</label>
          <textarea name="description" required></textarea>
        </div>
        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Add Rule</button>
        </div>
      </form>
    `)}

    ${card("📋 Competition Rules", db.rules.length ? `
      ${db.rules.map(rule => `
        <div class="notice-card" style="margin-bottom:12px">
          <h3>${esc(rule.title || "Rule")}</h3>
          <p>${esc(rule.description || rule.text || "")}</p>
          <button class="btn btn-danger btn-sm"
            style="margin-top:10px"
            onclick="deleteRule('${esc(rule.id)}')">Delete</button>
        </div>
      `).join("")}
    ` : emptyState("No rules added yet."))}
  `;
}

async function addRule(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  db.rules.push({
    id: uid(),
    title: String(form.get("title") || "").trim(),
    description: String(form.get("description") || "").trim()
  });

  if (await save()) {
    renderPortal();
    renderPublic();
    toast("Rule added.");
  }
}

async function deleteRule(id) {
  if (!confirm("Delete this rule?")) return;

  db.rules = db.rules.filter(rule => String(rule.id) !== String(id));

  if (await save()) {
    renderPortal();
    renderPublic();
  }
}

/* ============================================================
   17. NOTICE MANAGEMENT
============================================================ */

function viewNotices() {
  return `
    ${card("📢 Publish Notice", `
      <form class="form-grid" onsubmit="addNotice(event)">
        ${inputField("Notice Title", "title")}
        ${inputField("Notice Date", "date", today(), "date")}
        <div class="form-group" style="grid-column:1/-1">
          <label>Notice Details</label>
          <textarea name="message" required></textarea>
        </div>
        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Publish Notice</button>
        </div>
      </form>
    `)}

    ${card("📋 All Notices", db.notices.length ? `
      ${db.notices.map(notice => `
        <div class="notice-card" style="margin-bottom:12px">
          <h3>${esc(notice.title || "Notice")}</h3>
          <p>${esc(notice.message || notice.description || "")}</p>
          <small>${formatDate(notice.date)}</small>
          <div class="actions">
            <span class="badge ${notice.published === false ? "badge-warning" : "badge-success"}">
              ${notice.published === false ? "Unpublished" : "Published"}
            </span>
            <button class="btn btn-outline btn-sm"
              onclick="toggleNotice('${esc(notice.id)}')">
              ${notice.published === false ? "Publish" : "Unpublish"}
            </button>
            <button class="btn btn-danger btn-sm"
              onclick="deleteNotice('${esc(notice.id)}')">Delete</button>
          </div>
        </div>
      `).join("")}
    ` : emptyState("No notices created yet."))}
  `;
}

async function addNotice(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  db.notices.push({
    id: uid(),
    title: String(form.get("title") || "").trim(),
    message: String(form.get("message") || "").trim(),
    date: String(form.get("date") || today()),
    published: true
  });

  if (await save()) {
    renderPortal();
    renderPublic();
    toast("Notice published.");
  }
}

async function toggleNotice(id) {
  const notice = db.notices.find(item => String(item.id) === String(id));
  if (!notice) return;

  notice.published = notice.published === false;

  if (await save()) {
    renderPortal();
    renderPublic();
  }
}

async function deleteNotice(id) {
  if (!confirm("Delete this notice?")) return;

  db.notices = db.notices.filter(item => String(item.id) !== String(id));

  if (await save()) {
    renderPortal();
    renderPublic();
  }
}

/* ============================================================
   18. GALLERY MANAGEMENT
============================================================ */

function viewGallery() {
  return `
    ${card("🖼️ Add Gallery Item", `
      <form class="form-grid" onsubmit="addGallery(event)">
        ${inputField("Title", "title")}
        ${selectField("Media Type", "type", [
          { value: "image", label: "Image" },
          { value: "video", label: "Video" }
        ])}
        <div class="form-group" style="grid-column:1/-1">
          <label>Image / Video URL</label>
          <input name="url" type="url" placeholder="https://..." required>
        </div>
        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Add to Gallery</button>
        </div>
      </form>
    `)}

    ${card("Gallery Items", db.gallery.length ? `
      <div class="gallery-grid">
        ${db.gallery.map(item => `
          <div class="gallery-item">
            ${item.type === "video"
              ? `<video src="${esc(item.url)}" controls></video>`
              : `<img src="${esc(item.url)}" alt="${esc(item.title || "ECL Gallery")}" loading="lazy">`
            }
            <p>${esc(item.title || "ECL Event")}</p>
            <div style="padding:0 12px 12px">
              <button class="btn btn-danger btn-sm"
                onclick="deleteGallery('${esc(item.id)}')">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    ` : emptyState("No gallery items yet."))}
  `;
}

async function addGallery(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  const url = String(form.get("url") || "").trim();

  if (!/^https?:\/\//i.test(url)) {
    toast("Enter a valid URL.", "error");
    return;
  }

  db.gallery.push({
    id: uid(),
    title: String(form.get("title") || "").trim(),
    type: String(form.get("type") || "image"),
    url
  });

  if (await save()) {
    renderPortal();
    renderPublic();
    toast("Gallery item added.");
  }
}

async function deleteGallery(id) {
  if (!confirm("Delete this gallery item?")) return;

  db.gallery = db.gallery.filter(item => String(item.id) !== String(id));

  if (await save()) {
    renderPortal();
    renderPublic();
  }
}

/* ============================================================
   19. CERTIFICATES
============================================================ */

function viewCertificates() {
  return `
    ${card("📜 Issue Certificate", `
      <form class="form-grid" onsubmit="issueCertificate(event)">
        ${selectField("Student", "studentId", [
          { value: "", label: "Select Student" },
          ...allStudents().map(student => ({
            value: student.id,
            label: student.name + " (" + student.id + ")"
          }))
        ])}
        ${inputField("Certificate Title", "title", "Certificate of Participation")}
        ${inputField("Issue Date", "date", today(), "date")}
        ${inputField("Certificate ID", "certificateId", "ECL-" + Date.now())}
        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Issue Certificate</button>
        </div>
      </form>
    `)}

    ${card("Issued Certificates", db.certificates.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Certificate ID</th>
              <th>Student</th>
              <th>Title</th>
              <th>Date</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${db.certificates.map(certificate => `
              <tr>
                <td>${esc(certificate.certificateId || certificate.id)}</td>
                <td>${esc(certificate.studentName || certificate.studentId)}</td>
                <td>${esc(certificate.title || "")}</td>
                <td>${formatDate(certificate.date)}</td>
                <td>
                  <button class="btn btn-primary btn-sm"
                    onclick="printCertificate('${esc(certificate.id)}')">Print</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    ` : emptyState("No certificates issued yet."))}
  `;
}

async function issueCertificate(event) {
  event.preventDefault();

  const form = new FormData(event.target);
  const studentId = String(form.get("studentId") || "");

  const student = allStudents().find(user =>
    String(user.id) === studentId
  );

  if (!student) {
    toast("Select a valid student.", "error");
    return;
  }

  db.certificates.push({
    id: uid(),
    certificateId: String(form.get("certificateId") || ("ECL-" + Date.now())),
    studentId,
    studentName: student.name || student.id,
    title: String(form.get("title") || ""),
    date: String(form.get("date") || today())
  });

  if (await save()) {
    renderPortal();
    toast("Certificate issued.");
  }
}

function printCertificate(id) {
  const certificate = db.certificates.find(item =>
    String(item.id) === String(id)
  );

  if (!certificate) return;

  const popup = window.open("", "_blank");

  if (!popup) {
    toast("Allow pop-ups to print the certificate.", "error");
    return;
  }

  popup.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>ECL Certificate</title>
      <style>
        body{font-family:Georgia,serif;background:#f4f6fa;padding:30px;color:#10244b}
        .certificate{max-width:900px;margin:30px auto;background:white;border:12px double #d6a934;padding:65px;text-align:center}
        h1{font-size:42px;color:#10244b;margin:10px}
        h2{color:#b58b25;font-size:28px}
        .name{font-size:34px;font-weight:bold;margin:35px 0;color:#183b70}
        .id{margin-top:35px;font-size:13px}
        @media print{body{background:white;padding:0}.certificate{margin:0;min-height:80vh}}
      </style>
    </head>
    <body>
      <div class="certificate">
        <h2>EKALAVYA CLASSES</h2>
        <h1>Certificate</h1>
        <p>This certificate is proudly presented to</p>
        <div class="name">${esc(certificate.studentName || certificate.studentId)}</div>
        <p>For</p>
        <h2>${esc(certificate.title)}</h2>
        <p>In Ekalavya Champions League</p>
        <div class="id">
          Certificate ID: ${esc(certificate.certificateId || certificate.id)}
          <br>
          Date: ${formatDate(certificate.date)}
        </div>
        <br><br>
        <p>________________________</p>
        <p>Authorized Signature</p>
      </div>
      <script>window.onload=()=>window.print();<\/script>
    </body>
    </html>
  `);

  popup.document.close();
}

/* ============================================================
   20. SETTINGS
============================================================ */

function viewSettings() {
  return `
    ${card("⚙️ Account Settings", `
      <p style="color:var(--muted);font-size:13px;margin-bottom:15px">
        Manage your admin account password.
      </p>

      <form class="form-grid" onsubmit="changePassword(event)">
        ${inputField("Current Password", "oldPassword", "", "password")}
        ${inputField("New Password (minimum 8 characters)", "newPassword", "", "password", 'minlength="8"')}
        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn btn-primary" type="submit">Change Password</button>
        </div>
      </form>
    `)}

    ${card("☁️ Google Sheets Connection", `
      <p style="font-size:13px;color:var(--muted)">
        ECL data is stored in the connected Google Spreadsheet.
        Frontend does not store the main database in browser storage.
      </p>
      <div class="form-actions">
        <button class="btn btn-outline" onclick="refreshSheet()">Refresh Data</button>
        <button class="btn btn-outline" onclick="downloadJSON()">Download JSON Backup</button>
        <button class="btn btn-outline" onclick="exportCSV()">Export Scores CSV</button>
      </div>
    `)}
  `;
}

async function changePassword(event) {
  event.preventDefault();

  const form = new FormData(event.target);

  const oldPassword = String(form.get("oldPassword") || "");
  const newPassword = String(form.get("newPassword") || "");

  if (newPassword.length < 8) {
    toast("New password must contain at least 8 characters.", "error");
    return;
  }

  try {
    const result = await eclRequest({
      action: "changePassword",
      token: currentToken,
      oldPassword,
      newPassword
    });

    toast(result?.message || "Password changed successfully.");

    event.target.reset();

  } catch (error) {
    toast(error.message, "error");
  }
}

/* ============================================================
   21. STUDENT PORTAL
============================================================ */

function myStudentData() {
  return db.student || currentUser || {};
}

function myProfileId() {
  const student = myStudentData();
  return student.id || student.userId || currentUser?.id || "";
}

function viewMyProfile() {
  const student = myStudentData();

  return `
    ${card("👤 Student Information", `
      <div class="stat-grid">
        <div class="stat-card">
          <span>Name</span>
          <strong style="font-size:18px">${esc(student.name || currentUser?.name || "-")}</strong>
        </div>
        <div class="stat-card">
          <span>Login ID</span>
          <strong style="font-size:18px">${esc(student.id || currentUser?.id || "-")}</strong>
        </div>
        <div class="stat-card">
          <span>Team</span>
          <strong style="font-size:18px">${esc(teamName(student.teamId))}</strong>
        </div>
      </div>
      <p style="font-size:12px;color:var(--muted)">
        Contact your ECL administrator if your profile information needs correction.
      </p>
    `)}
  `;
}

function viewMySchedule() {
  return card("📅 My Event Schedule", db.schedule.length ? `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>Date</th>
            <th>Time</th>
            <th>Activity</th>
            <th>Venue</th>
          </tr>
        </thead>
        <tbody>
          ${db.schedule.map(row => `
            <tr>
              <td>${esc(eventName(row.eventId))}</td>
              <td>${formatDate(row.date)}</td>
              <td>${esc(row.startTime || "")} - ${esc(row.endTime || "")}</td>
              <td>${esc(row.activity || "")}</td>
              <td>${esc(row.venue || "")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  ` : emptyState("Schedule has not been published yet."));
}

function viewMyResults() {
  return card("🏆 My Results", db.marks.length ? `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>Team</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          ${db.marks.map(mark => `
            <tr>
              <td>${esc(eventName(mark.eventId))}</td>
              <td>${esc(teamName(mark.teamId))}</td>
              <td>${Number(mark.score || 0)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  ` : emptyState("Results are not available yet."));
}

function viewMyNotices() {
  return card("📢 Published Notices", db.notices.length ? `
    ${db.notices.map(notice => `
      <div class="notice-card" style="margin-bottom:12px">
        <h3>${esc(notice.title || "Notice")}</h3>
        <p>${esc(notice.message || notice.description || "")}</p>
        <small>${formatDate(notice.date)}</small>
      </div>
    `).join("")}
  ` : emptyState("No published notices."));
}

function viewMyCertificates() {
  return card("📜 My Certificates", db.certificates.length ? `
    ${db.certificates.map(certificate => `
      <div class="notice-card" style="margin-bottom:12px">
        <h3>${esc(certificate.title || "Certificate")}</h3>
        <p>Certificate ID: ${esc(certificate.certificateId || certificate.id)}</p>
        <p>Date: ${formatDate(certificate.date)}</p>
        <button class="btn btn-primary btn-sm"
          onclick="printCertificate('${esc(certificate.id)}')">
          Print Certificate
        </button>
      </div>
    `).join("")}
  ` : emptyState("No certificates have been issued to you yet."));
}

/* ============================================================
   22. PUBLIC WEBSITE
============================================================ */

function renderPublic() {
  renderPublicEvents();
  renderPublicTeams();
  renderPublicLeaderboard();
  renderPublicGallery();
  renderPublicNotices();
}

function renderPublicEvents() {
  const element = $("publicEvents");
  if (!element) return;

  element.innerHTML = db.events.length ? db.events.map(event => `
    <article class="event-card reveal">
      <span class="event-date">${formatDate(event.date)}</span>
      <h3>${esc(event.name)}</h3>
      <p>${esc(event.description || "ECL Competition Event")}</p>
      <div style="margin-top:13px">
        <span class="badge">${esc(event.status || "upcoming")}</span>
      </div>
    </article>
  `).join("") : emptyState("Events will be announced soon.");
}

function renderPublicTeams() {
  const element = $("publicTeams");
  if (!element) return;

  element.innerHTML = db.teams.length ? db.teams.map(team => `
    <article class="team-card reveal">
      <div class="team-icon">${esc(team.name.slice(0, 1))}</div>
      <h3>${esc(team.name)}</h3>
      <p>ECL Competition Team</p>
    </article>
  `).join("") : emptyState("Teams will be announced soon.");
}

function renderPublicLeaderboard() {
  const element = $("publicLeaderboard");
  if (!element) return;

  element.innerHTML = leaderTable();
}

function renderPublicGallery() {
  const element = $("publicGallery");
  if (!element) return;

  element.innerHTML = db.gallery.length ? db.gallery.map(item => `
    <article class="gallery-item reveal">
      ${item.type === "video"
        ? `<video src="${esc(item.url)}" controls preload="metadata"></video>`
        : `<img src="${esc(item.url)}" alt="${esc(item.title || "ECL Gallery")}" loading="lazy">`
      }
      <p>${esc(item.title || "ECL Event")}</p>
    </article>
  `).join("") : emptyState("ECL event photos and videos will appear here.");
}

function renderPublicNotices() {
  const element = $("publicNotices");
  if (!element) return;

  const notices = db.notices.filter(notice =>
    notice.published !== false
  );

  element.innerHTML = notices.length ? notices.map(notice => `
    <article class="notice-card reveal">
      <h3>${esc(notice.title || "Notice")}</h3>
      <p>${esc(notice.message || notice.description || "")}</p>
      <small>${formatDate(notice.date)}</small>
    </article>
  `).join("") : emptyState("No new notices.");
}

/* ============================================================
   23. EXPORT / BACKUP
============================================================ */

function downloadFile(filename, content, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadJSON() {
  if (currentUser?.role !== "admin") return;

  downloadFile(
    "ECL-Backup-" + today() + ".json",
    JSON.stringify(db, null, 2),
    "application/json"
  );

  toast("JSON backup downloaded.");
}

function exportCSV() {
  if (currentUser?.role !== "admin") return;

  const rows = [
    ["Event", "Team", "Score", "Remarks"]
  ];

  db.marks.forEach(mark => {
    rows.push([
      eventName(mark.eventId),
      teamName(mark.teamId),
      mark.score || 0,
      mark.remarks || ""
    ]);
  });

  const csv = rows.map(row =>
    row.map(value =>
      '"' + String(value).replace(/"/g, '""') + '"'
    ).join(",")
  ).join("\n");

  downloadFile(
    "ECL-Scores-" + today() + ".csv",
    "\uFEFF" + csv,
    "text/csv;charset=utf-8"
  );

  toast("CSV exported.");
}

/* ============================================================
   24. REVEAL ANIMATIONS
============================================================ */

let revealObserver = null;

function setupRevealObserver() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.querySelectorAll(".reveal").forEach(element => {
      element.classList.add("revealed");
    });
    return;
  }

  if (!("IntersectionObserver" in window)) {
    document.querySelectorAll(".reveal").forEach(element => {
      element.classList.add("revealed");
    });
    return;
  }

  revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("revealed");
        revealObserver.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.08,
    rootMargin: "0px 0px -35px 0px"
  });

  observeReveals(document);
}

function observeReveals(root) {
  if (!revealObserver) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.querySelectorAll?.(".reveal").forEach(element => {
        element.classList.add("revealed");
      });
    }
    return;
  }

  root.querySelectorAll?.(".reveal:not(.revealed)").forEach(element => {
    revealObserver.observe(element);
  });
}

/* ============================================================
   25. SESSION RESTORE
============================================================ */

async function restoreSession() {
  if (!currentToken) return false;

  try {
    const user = await eclRequest({
      action: "me",
      token: currentToken
    });

    if (!user) throw new Error("Session expired.");

    currentUser = user;

    await loadPortalData();
    showPortal();

    return true;

  } catch (error) {
    console.warn("Session restore failed:", error.message);

    currentToken = "";
    currentUser = null;

    sessionStorage.removeItem(SESSION_KEY);

    return false;
  }
}

/* ============================================================
   26. EVENT LISTENERS
============================================================ */

document.addEventListener("DOMContentLoaded", async () => {
  setupRevealObserver();

  initializeBridge();

  const loginForm = $("loginForm");

  if (loginForm) {
    loginForm.addEventListener("submit", login);
  }

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeLogin();
    }
  });

  const modal = $("loginModal");

  modal?.addEventListener("click", event => {
    if (event.target.classList.contains("modal-backdrop")) {
      closeLogin();
    }
  });

  try {
    await waitForBridge(20000);

    const restored = await restoreSession();

    if (!restored) {
      await getPublicData();
    }

  } catch (error) {
    console.error("ECL startup error:", error);
    setSyncStatus("Backend unavailable", "offline");
    renderPublic();
  }
});

/* ============================================================
   27. GLOBAL FUNCTIONS FOR HTML BUTTONS
============================================================ */

window.openLogin = openLogin;
window.closeLogin = closeLogin;
window.login = login;
window.logout = logout;

window.goTab = goTab;
window.refreshSheet = refreshSheet;

window.saveEventForm = saveEventForm;
window.deleteEvent = deleteEvent;

window.saveTeamCards = saveTeamCards;

window.createStudent = createStudent;
window.toggleStudent = toggleStudent;
window.deleteStudent = deleteStudent;

window.addScheduleRow = addScheduleRow;
window.deleteScheduleRow = deleteScheduleRow;

window.addScore = addScore;
window.deleteScore = deleteScore;

window.saveAttendanceRows = saveAttendanceRows;

window.addRule = addRule;
window.deleteRule = deleteRule;

window.addNotice = addNotice;
window.toggleNotice = toggleNotice;
window.deleteNotice = deleteNotice;

window.addGallery = addGallery;
window.deleteGallery = deleteGallery;

window.issueCertificate = issueCertificate;
window.printCertificate = printCertificate;

window.changePassword = changePassword;
window.downloadJSON = downloadJSON;
window.exportCSV = exportCSV;

console.log("ECL Frontend Version 3.0 initialized.");
