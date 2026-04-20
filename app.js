const STORAGE_KEY = "emachinecheck.machines.v1";
const USERS_KEY = "emachinecheck.users.v1";
const SESSION_KEY = "emachinecheck.session.v1";
const PENDING_ROUTE_KEY = "emachinecheck.pendingRoute.v1";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

const MESSAGES = Object.freeze({
  notRegistered: "Machine is not registered!",
  alreadyRegistered: "Machine is already registered!",
  invalidCredentials: "Invalid credentials",
  emailExists: "An account with this email already exists",
});

function nowISO() {
  return new Date().toISOString();
}

function nowMs() {
  return Date.now();
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function randomId(prefix = "id") {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${nowMs().toString(16)}`;
}

function normalizeSerial(serial) {
  return String(serial || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function sanitizeText(input, maxLen = 120) {
  // Keep only safe printable characters; collapse whitespace.
  return String(input || "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeEmail(input) {
  return normalizeEmail(sanitizeText(input, 120));
}

function sanitizeName(input) {
  return sanitizeText(input, 60);
}

function validateName(name) {
  const v = sanitizeName(name);
  if (v.length < 2) return { ok: false, message: "Name must be at least 2 characters" };
  if (!/^[a-zA-Z][a-zA-Z\s.'-]*$/.test(v)) return { ok: false, message: "Name contains invalid characters" };
  return { ok: true, value: v };
}

function validateStudentId(studentId) {
  const v = sanitizeText(studentId, 20);
  if (!/^\d{6,12}$/.test(v)) return { ok: false, message: "Student ID must be 6–12 digits" };
  return { ok: true, value: v };
}

function validateSerial(serial) {
  const v = normalizeSerial(sanitizeText(serial, 32));
  if (v.length < 5 || v.length > 20) return { ok: false, message: "Serial must be 5–20 characters" };
  if (!/^[A-Z0-9-]+$/.test(v)) return { ok: false, message: "Serial can contain A–Z, 0–9 and '-'" };
  return { ok: true, value: v };
}

function validateEmailStrict(email) {
  const v = sanitizeEmail(email);
  if (!validateEmail(v)) return { ok: false, message: "Enter a valid email" };
  return { ok: true, value: v };
}

function normalizeRwPhone(input) {
  const raw = sanitizeText(input, 24).replace(/\s+/g, "");
  // Accept +2507XXXXXXXX, 07XXXXXXXX, 7XXXXXXXX (normalize to +2507XXXXXXXX)
  if (raw.startsWith("+")) return raw;
  if (raw.startsWith("07")) return `+25${raw.replace(/^0/, "")}`; // +2507...
  if (raw.startsWith("7")) return `+250${raw}`;
  return raw;
}

function validateRwPhone(phone) {
  const v = normalizeRwPhone(phone);
  if (!/^\+2507\d{8}$/.test(v)) return { ok: false, message: "Phone must be in format +2507XXXXXXXX" };
  return { ok: true, value: v };
}

function validateNationalId(nationalId) {
  const v = sanitizeText(nationalId, 32).replace(/\s+/g, "");
  if (!/^\d{16}$/.test(v)) return { ok: false, message: "National ID must be 16 digits" };
  return { ok: true, value: v };
}

function validateFaculty(faculty) {
  const v = sanitizeText(faculty, 60);
  if (v.length < 2) return { ok: false, message: "Faculty is required" };
  if (!/^[a-zA-Z][a-zA-Z\s.'-]*$/.test(v)) return { ok: false, message: "Faculty contains invalid characters" };
  return { ok: true, value: v };
}

function validateComputerType(value) {
  const v = sanitizeText(value, 20).toLowerCase();
  const allowed = new Set(["laptop", "desktop", "tablet", "other"]);
  if (!allowed.has(v)) return { ok: false, message: "Select a computer type" };
  return { ok: true, value: v };
}

function maskValue(value, { keepStart = 0, keepEnd = 3 } = {}) {
  const s = String(value || "");
  if (!s) return "—";
  if (s.length <= keepStart + keepEnd) return "•".repeat(Math.max(4, s.length));
  return `${s.slice(0, keepStart)}${"•".repeat(Math.min(10, s.length - keepStart - keepEnd))}${s.slice(-keepEnd)}`;
}

function loadMachines() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
    return {};
  } catch {
    return {};
  }
}

function saveMachines(machines) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(machines));
}

function getMachine(serial) {
  const machines = loadMachines();
  return machines[normalizeSerial(serial)] || null;
}

function setMachine(serial, data) {
  const machines = loadMachines();
  machines[normalizeSerial(serial)] = data;
  saveMachines(machines);
}

function loadUsers() {
  const raw = localStorage.getItem(USERS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
    return {};
  } catch {
    return {};
  }
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function findUserByEmail(email) {
  const users = loadUsers();
  return users[normalizeEmail(email)] || null;
}

function setUser(user) {
  const users = loadUsers();
  users[normalizeEmail(user.email)] = user;
  saveUsers(users);
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input));
  if (globalThis.crypto?.subtle?.digest) {
    const buf = await globalThis.crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  // Fallback for old browsers (not cryptographically strong).
  let hash = 0;
  for (const ch of String(input)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return `fallback_${Math.abs(hash)}`;
}

async function hashPassword(email, password) {
  return sha256Hex(`${normalizeEmail(email)}::${password}`);
}

function loadSession() {
  const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveSession(session, rememberMe) {
  const payload = JSON.stringify(session);
  sessionStorage.setItem(SESSION_KEY, payload);
  if (rememberMe) localStorage.setItem(SESSION_KEY, payload);
  else localStorage.removeItem(SESSION_KEY);
}

function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}

function getSession() {
  const session = loadSession();
  if (!session) return null;
  if (typeof session.expiresAtMs !== "number") return null;
  if (nowMs() > session.expiresAtMs) {
    clearSession();
    return null;
  }
  return session;
}

function isAuthed() {
  return Boolean(getSession());
}

function getCurrentUser() {
  const session = getSession();
  if (!session) return null;
  return findUserByEmail(session.email);
}

function $(sel) {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
}

function show(el, on) {
  el.hidden = !on;
}

function setAlert(alertEl, textEl, message) {
  if (textEl) textEl.textContent = message || "";
  show(alertEl, Boolean(message));
}

function clearErrors(form) {
  form.querySelectorAll("[data-error-for]").forEach((n) => (n.textContent = ""));
}

function setFieldError(form, name, message) {
  const out = form.querySelector(`[data-error-for="${name}"]`);
  if (out) out.textContent = message || "";
}

function requireValue(form, name, value, message) {
  if (!String(value || "").trim()) {
    setFieldError(form, name, message);
    return false;
  }
  return true;
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function routeTo(hash) {
  if (!hash.startsWith("#/")) window.location.hash = "#/landing";
  else window.location.hash = hash;
}

function setTopbarVisible(visible) {
  $("#topbar").dataset.visible = visible ? "true" : "false";
}

function syncAuthUI() {
  const authed = isAuthed();
  const loginTop = $("#loginBtnTop");
  const signupTop = $("#signupBtnTop");
  const logout = $("#logoutBtn");
  const badge = $("#userBadge");
  logout.hidden = !authed;
  loginTop.hidden = authed;
  signupTop.hidden = authed;

  const user = getCurrentUser();
  if (authed && user) {
    // Avoid sensitive data in header (no email)
    const safeName = sanitizeText(user.name, 30);
    badge.textContent = safeName ? `Signed in: ${safeName}` : "Signed in";
    badge.hidden = false;
  } else {
    badge.textContent = "";
    badge.hidden = true;
  }
}

function activatePage(pageId) {
  document.querySelectorAll("[data-page]").forEach((p) => p.classList.remove("is-active"));
  const page = $(`#${pageId}`);
  page.classList.add("is-active");

  // Topbar only on non-landing pages
  setTopbarVisible(pageId !== "page-landing");
  syncAuthUI();
}

function parseRoute() {
  const raw = window.location.hash || "#/landing";
  const path = raw.replace(/^#\//, "").trim();
  return path || "landing";
}

let currentUserType = "student";

function setUserType(nextType) {
  currentUserType = nextType === "visitor" ? "visitor" : "student";

  document.querySelectorAll('[data-user-type]').forEach((btn) => {
    const type = btn.getAttribute("data-user-type");
    btn.classList.toggle("is-active", type === currentUserType);
  });

  const studentIdField = $("#studentIdField");
  const studentIdInput = $("#studentId");
  const natIdField = $("#visitorNationalIdField");
  const natIdInput = $("#nationalId");
  const facultyField = $("#studentFacultyField");
  const facultyInput = $("#faculty");
  const computerField = $("#studentComputerTypeField");
  const computerInput = $("#computerType");

  if (currentUserType === "visitor") {
    studentIdField.style.display = "none";
    studentIdInput.removeAttribute("required");
    facultyField.style.display = "none";
    facultyInput.removeAttribute("required");
    computerField.style.display = "none";
    computerInput.removeAttribute("required");
    natIdField.style.display = "";
    natIdInput.setAttribute("required", "required");
  } else {
    studentIdField.style.display = "";
    studentIdInput.setAttribute("required", "required");
    facultyField.style.display = "";
    facultyInput.setAttribute("required", "required");
    computerField.style.display = "";
    computerInput.setAttribute("required", "required");
    natIdField.style.display = "none";
    natIdInput.removeAttribute("required");
  }
}

let revealSensitive = false;

function showStatusResult(machine) {
  const pill = $("#statusPill");
  const name = $("#statusName");
  const serial = $("#statusSerial");
  const date = $("#statusDate");
  const sidRow = $("#statusStudentIdRow");
  const sid = $("#statusStudentId");
  const nidRow = $("#statusNationalIdRow");
  const nid = $("#statusNationalId");
  const phoneRow = $("#statusPhoneRow");
  const phone = $("#statusPhone");
  const facultyRow = $("#statusFacultyRow");
  const faculty = $("#statusFaculty");
  const computerRow = $("#statusComputerRow");
  const computer = $("#statusComputer");
  const toggleBtn = $("#toggleSensitiveBtn");

  pill.textContent = machine.userType === "visitor" ? "Visitor" : "Student";
  pill.classList.toggle("is-student", machine.userType !== "visitor");

  name.textContent = machine.name;
  serial.textContent = machine.serial;
  date.textContent = formatDate(machine.registeredAt);

  if (machine.userType === "visitor") {
    sidRow.style.display = "none";
    facultyRow.style.display = "none";
    computerRow.style.display = "none";
    nidRow.style.display = "";
    nid.textContent = revealSensitive ? (machine.nationalId || "—") : maskValue(machine.nationalId, { keepEnd: 4 });
  } else {
    sidRow.style.display = "";
    sid.textContent = revealSensitive ? (machine.studentId || "—") : maskValue(machine.studentId, { keepEnd: 3 });
    facultyRow.style.display = "";
    computerRow.style.display = "";
    faculty.textContent = machine.faculty || "—";
    const ct = machine.computerType || "";
    computer.textContent = ct ? ct.slice(0, 1).toUpperCase() + ct.slice(1) : "—";
    nidRow.style.display = "none";
  }

  phoneRow.style.display = "";
  phone.textContent = revealSensitive ? (machine.phone || "—") : maskValue(machine.phone, { keepStart: 4, keepEnd: 2 });

  toggleBtn.textContent = revealSensitive ? "Hide sensitive" : "Reveal sensitive";

  show($("#statusResult"), true);
}

function hideStatusResult() {
  show($("#statusResult"), false);
}

function initRegister() {
  document.querySelectorAll("[data-user-type]").forEach((btn) => {
    btn.addEventListener("click", () => setUserType(btn.getAttribute("data-user-type")));
  });

  const form = $("#registerForm");
  const alert = $("#registerAlert");
  const alertText = $("#registerAlertText");

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    clearErrors(form);
    setAlert(alert, alertText, "");

    const nameRaw = form.name.value;
    const studentIdRaw = form.studentId?.value;
    const nationalIdRaw = form.nationalId?.value;
    const phoneRaw = form.phone?.value;
    const facultyRaw = form.faculty?.value;
    const computerTypeRaw = form.computerType?.value;
    const serialRaw = form.serial.value;

    const okNamePresent = requireValue(form, "name", nameRaw, "Name is required");
    const okSerialPresent = requireValue(form, "serial", serialRaw, "Serial Number is required");
    if (!okNamePresent || !okSerialPresent) return;

    const nameV = validateName(nameRaw);
    if (!nameV.ok) {
      setFieldError(form, "name", nameV.message);
      return;
    }

    const serialV = validateSerial(serialRaw);
    if (!serialV.ok) {
      setFieldError(form, "serial", serialV.message);
      return;
    }
    const serial = serialV.value;

    let okStudentId = true;
    if (currentUserType === "student") {
      okStudentId = requireValue(form, "studentId", studentIdRaw, "Student ID is required");
      if (!okStudentId) return;

      const sidV = validateStudentId(studentIdRaw);
      if (!sidV.ok) {
        setFieldError(form, "studentId", sidV.message);
        return;
      }
    }

    if (!okStudentId) return;

    const okPhonePresent = requireValue(form, "phone", phoneRaw, "Phone number is required");
    if (!okPhonePresent) return;
    const phoneV = validateRwPhone(phoneRaw);
    if (!phoneV.ok) {
      setFieldError(form, "phone", phoneV.message);
      return;
    }

    if (getMachine(serial)) {
      setAlert(alert, alertText, MESSAGES.alreadyRegistered);
      return;
    }

    const studentIdSanitized =
      currentUserType === "student" ? validateStudentId(studentIdRaw).value : "";

    let nationalIdSanitized = "";
    let facultySanitized = "";
    let computerTypeSanitized = "";

    if (currentUserType === "visitor") {
      const okNatPresent = requireValue(form, "nationalId", nationalIdRaw, "National ID is required");
      if (!okNatPresent) return;
      const natV = validateNationalId(nationalIdRaw);
      if (!natV.ok) {
        setFieldError(form, "nationalId", natV.message);
        return;
      }
      nationalIdSanitized = natV.value;
    } else {
      const okFacPresent = requireValue(form, "faculty", facultyRaw, "Faculty is required");
      if (!okFacPresent) return;
      const facV = validateFaculty(facultyRaw);
      if (!facV.ok) {
        setFieldError(form, "faculty", facV.message);
        return;
      }
      facultySanitized = facV.value;

      const okCompPresent = requireValue(form, "computerType", computerTypeRaw, "Computer type is required");
      if (!okCompPresent) return;
      const compV = validateComputerType(computerTypeRaw);
      if (!compV.ok) {
        setFieldError(form, "computerType", compV.message);
        return;
      }
      computerTypeSanitized = compV.value;
    }

    const record = {
      userType: currentUserType,
      name: nameV.value,
      studentId: studentIdSanitized,
      nationalId: nationalIdSanitized,
      phone: phoneV.value,
      faculty: facultySanitized,
      computerType: computerTypeSanitized,
      serial,
      registeredAt: nowISO(),
    };

    setMachine(serial, record);
    form.reset();
    setUserType("student");
    routeTo("#/status");
    setTimeout(() => {
      const serialLookup = document.querySelector("#serialLookup");
      if (serialLookup) {
        serialLookup.value = serial;
        serialLookup.focus();
      }
    }, 0);
  });
}

function initStatus() {
  const form = $("#statusForm");
  const alert = $("#statusAlert");
  const alertText = $("#statusAlertText");

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    clearErrors(form);
    setAlert(alert, alertText, "");
    hideStatusResult();

    const serialRaw = form.serialLookup.value;
    const ok = requireValue(form, "serialLookup", serialRaw, "Serial Number is required");
    if (!ok) return;

    const serialV = validateSerial(serialRaw);
    if (!serialV.ok) {
      setFieldError(form, "serialLookup", serialV.message);
      return;
    }
    const serial = serialV.value;

    const machine = getMachine(serial);
    if (!machine) {
      setAlert(alert, alertText, MESSAGES.notRegistered);
      return;
    }

    showStatusResult(machine);
  });

  $("#toggleSensitiveBtn").addEventListener("click", () => {
    revealSensitive = !revealSensitive;
    const currentSerial = $("#statusSerial").textContent;
    if (currentSerial && currentSerial !== "—") {
      const m = getMachine(currentSerial);
      if (m) showStatusResult(m);
    }
  });
}

function initLogin() {
  const form = $("#loginForm");
  const alert = $("#loginAlert");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors(form);
    show(alert, false);

    const emailRaw = String(form.email.value || "");
    const password = String(form.password.value || "");
    const rememberMe = Boolean(form.rememberMe?.checked);

    const okEmailPresent = requireValue(form, "email", emailRaw, "Email is required");
    const okPwd = requireValue(form, "password", password, "Password is required");
    if (!okEmailPresent || !okPwd) return;

    const emailV = validateEmailStrict(emailRaw);
    if (!emailV.ok) {
      setFieldError(form, "email", emailV.message);
      return;
    }
    const email = emailV.value;

    const user = findUserByEmail(email);
    if (!user) {
      show(alert, true);
      return;
    }

    const passHash = await hashPassword(email, password);
    if (passHash !== user.passwordHash) {
      show(alert, true);
      return;
    }

    const session = {
      token: randomId("sess"),
      email: user.email,
      createdAtMs: nowMs(),
      expiresAtMs: nowMs() + SESSION_TTL_MS,
    };
    saveSession(session, rememberMe);
    syncAuthUI();

    const pending = sessionStorage.getItem(PENDING_ROUTE_KEY);
    if (pending) {
      sessionStorage.removeItem(PENDING_ROUTE_KEY);
      routeTo(pending);
    } else {
      routeTo("#/home");
    }
  });
}

function initSignup() {
  const form = $("#signupForm");
  const alert = $("#signupAlert");
  const alertText = $("#signupAlertText");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors(form);
    show(alert, false);

    const nameRaw = String(form.signupName.value || "");
    const emailRaw = String(form.signupEmail.value || "");
    const password = String(form.signupPassword.value || "");
    const password2 = String(form.signupPassword2.value || "");

    const okNamePresent = requireValue(form, "signupName", nameRaw, "Name is required");

    const okEmailPresent = requireValue(form, "signupEmail", emailRaw, "Email is required");

    const okPwd = requireValue(form, "signupPassword", password, "Password is required");
    const okPwd2 = requireValue(form, "signupPassword2", password2, "Confirm your password");

    if (!okNamePresent || !okEmailPresent || !okPwd || !okPwd2) return;

    const nameV = validateName(nameRaw);
    if (!nameV.ok) {
      setFieldError(form, "signupName", nameV.message);
      return;
    }

    const emailV = validateEmailStrict(emailRaw);
    if (!emailV.ok) {
      setFieldError(form, "signupEmail", emailV.message);
      return;
    }
    const email = emailV.value;

    let okMatch = true;
    if (password && password2 && password !== password2) {
      okMatch = false;
      setFieldError(form, "signupPassword2", "Passwords do not match");
    }

    let okStrength = true;
    if (password && password.length < 6) {
      okStrength = false;
      setFieldError(form, "signupPassword", "Use at least 6 characters");
    }

    if (!okMatch || !okStrength) return;

    if (findUserByEmail(email)) {
      setAlert(alert, alertText, MESSAGES.emailExists);
      return;
    }

    const user = {
      id: randomId("usr"),
      name: nameV.value,
      email,
      passwordHash: await hashPassword(email, password),
      createdAt: nowISO(),
    };

    setUser(user);

    const session = {
      token: randomId("sess"),
      email: user.email,
      createdAtMs: nowMs(),
      expiresAtMs: nowMs() + SESSION_TTL_MS,
    };
    saveSession(session, false);
    syncAuthUI();
    routeTo("#/home");
  });
}

function initTopbar() {
  $("#logoutBtn").addEventListener("click", () => {
    clearSession();
    syncAuthUI();
    routeTo("#/landing");
  });
}

function handleRoute() {
  const path = parseRoute();

  const map = {
    landing: "page-landing",
    home: "page-home",
    register: "page-register",
    status: "page-status",
    login: "page-login",
    signup: "page-signup",
    about: "page-about",
    contact: "page-contact",
  };

  const protectedPaths = new Set(["home", "register", "status"]);
  if (protectedPaths.has(path) && !isAuthed()) {
    sessionStorage.setItem(PENDING_ROUTE_KEY, `#/${path}`);
    routeTo("#/login");
    return;
  }

  // If already logged in, keep auth pages out of the way.
  if ((path === "login" || path === "signup") && isAuthed()) {
    routeTo("#/home");
    return;
  }

  const pageId = map[path] || "page-landing";
  activatePage(pageId);

  // Small UX touches per page
  if (pageId === "page-register") {
    revealSensitive = false;
    setUserType(currentUserType);
    setTimeout(() => $("#name").focus(), 0);
  }
  if (pageId === "page-status") {
    revealSensitive = false;
    const btn = document.querySelector("#toggleSensitiveBtn");
    if (btn) btn.textContent = "Reveal sensitive";
    setTimeout(() => $("#serialLookup").focus(), 0);
  }
  if (pageId === "page-login") {
    setTimeout(() => $("#email").focus(), 0);
  }
  if (pageId === "page-signup") {
    setTimeout(() => $("#signupName").focus(), 0);
  }
}

function seedDemoDataOnce() {
  const machines = loadMachines();
  const hasAny = Object.keys(machines).length > 0;
  if (hasAny) return;

  const demo = [
    { userType: "student", name: "John Doe", studentId: "123456789", serial: "HFB345HFG" },
    { userType: "visitor", name: "Visitor User", studentId: "", serial: "VIS001XY" },
  ];

  demo.forEach((m) => {
    setMachine(m.serial, { ...m, serial: normalizeSerial(m.serial), registeredAt: nowISO() });
  });
}

async function seedDefaultAdminOnce() {
  const existing = findUserByEmail("admin@emachinecheck.local");
  if (existing) return;

  const user = {
    id: randomId("usr"),
    name: "Admin",
    email: "admin@emachinecheck.local",
    passwordHash: await hashPassword("admin@emachinecheck.local", "admin123"),
    createdAt: nowISO(),
  };

  setUser(user);
}

function main() {
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  initTopbar();
  initRegister();
  initStatus();
  initLogin();
  initSignup();

  seedDemoDataOnce();
  seedDefaultAdminOnce().finally(() => {
    handleRoute();
  });

  window.addEventListener("hashchange", handleRoute);
}

document.addEventListener("DOMContentLoaded", main);

