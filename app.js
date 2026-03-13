import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDlZUn28ruQHrTHa-o1LxZw_s54NK5e114",
  authDomain: "datasheet-eac3b.firebaseapp.com",
  projectId: "datasheet-eac3b",
  storageBucket: "datasheet-eac3b.firebasestorage.app",
  messagingSenderId: "428931862432",
  appId: "1:428931862432:web:ff2f99bbe9227003869ec5",
  measurementId: "G-K1J141N8BL"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (id) => document.getElementById(id);

const guestBtn = $("guestBtn");
const logoutBtn = $("logoutBtn");
const loginBtn = $("loginBtn");
const registerBtn = $("registerBtn");
const emailInput = $("emailInput");
const passwordInput = $("passwordInput");
const authStatus = $("authStatus");
const sessionRoleBadge = $("sessionRoleBadge");
const sessionEmail = $("sessionEmail");

const totalComputersStat = $("totalComputersStat");
const chargingCablesStat = $("chargingCablesStat");
const studentsTodayStat = $("studentsTodayStat");
const chargedCountStat = $("chargedCountStat");
const notChargedCountStat = $("notChargedCountStat");

const totalComputersInput = $("totalComputersInput");
const chargingCablesInput = $("chargingCablesInput");
const studentsTodayInput = $("studentsTodayInput");
const saveStatsBtn = $("saveStatsBtn");
const statsStatus = $("statsStatus");
const statsEditBadge = $("statsEditBadge");

const computerNumberInput = $("computerNumberInput");
const computerNameInput = $("computerNameInput");
const computerAssignedToInput = $("computerAssignedToInput");
const computerChargedInput = $("computerChargedInput");
const computerNotesInput = $("computerNotesInput");
const addComputerBtn = $("addComputerBtn");
const computerStatus = $("computerStatus");
const computerEditBadge = $("computerEditBadge");

const searchInput = $("searchInput");
const computersTableBody = $("computersTableBody");

let currentUser = null;
let currentRole = "guest";
let guestMode = true;
let statsData = {
  totalComputers: 0,
  chargingCables: 0,
  studentsToday: 0,
};
let computers = [];

const statsDocRef = doc(db, "appData", "main", "stats", "current");
const computersColRef = collection(db, "appData", "main", "computers");

function isEditor() {
  return currentRole === "editor" || currentRole === "admin";
}

function setStatus(el, message, isError = false) {
  el.textContent = message || "";
  el.style.color = isError ? "#fda4af" : "";
}

function refreshPermissionsUi() {
  const canEdit = isEditor();

  [
    totalComputersInput,
    chargingCablesInput,
    studentsTodayInput,
    saveStatsBtn,
    computerNumberInput,
    computerNameInput,
    computerAssignedToInput,
    computerChargedInput,
    computerNotesInput,
    addComputerBtn,
  ].forEach((el) => {
    el.disabled = !canEdit;
  });

  statsEditBadge.textContent = canEdit ? "Editable" : "Read only";
  computerEditBadge.textContent = canEdit ? "Editable" : "Read only";

  sessionRoleBadge.textContent = currentRole.charAt(0).toUpperCase() + currentRole.slice(1);
  sessionRoleBadge.className = `role-badge ${canEdit ? "role-editor" : "role-guest"}`;

  if (currentUser) {
    sessionEmail.textContent = currentUser.email || "Signed in";
    logoutBtn.classList.remove("hidden");
  } else {
    sessionEmail.textContent = "Read only";
    logoutBtn.classList.add("hidden");
  }
}

function applyStatsToUi() {
  totalComputersStat.textContent = statsData.totalComputers ?? 0;
  chargingCablesStat.textContent = statsData.chargingCables ?? 0;
  studentsTodayStat.textContent = statsData.studentsToday ?? 0;

  totalComputersInput.value = statsData.totalComputers ?? 0;
  chargingCablesInput.value = statsData.chargingCables ?? 0;
  studentsTodayInput.value = statsData.studentsToday ?? 0;

  const chargedCount = computers.filter((item) => item.charged === true).length;
  const notChargedCount = computers.filter((item) => item.charged === false).length;

  chargedCountStat.textContent = chargedCount;
  notChargedCountStat.textContent = notChargedCount;
}

function clearComputerForm() {
  computerNumberInput.value = "";
  computerNameInput.value = "";
  computerAssignedToInput.value = "";
  computerChargedInput.value = "true";
  computerNotesInput.value = "";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderComputers() {
  const term = searchInput.value.trim().toLowerCase();
  const filtered = computers.filter((item) => {
    const haystack = `${item.number} ${item.name} ${item.assignedTo || ""} ${item.notes || ""}`.toLowerCase();
    return haystack.includes(term);
  });

  if (!filtered.length) {
    computersTableBody.innerHTML = `<tr><td colspan="6" class="empty-cell">No matching computers found.</td></tr>`;
    applyStatsToUi();
    return;
  }

  computersTableBody.innerHTML = filtered
    .map((item) => {
      const chargedClass = item.charged ? "charge-yes" : "charge-no";
      const chargedText = item.charged ? "Charged" : "Not charged";
      const readOnlyActions = `<span class="session-email">Guest</span>`;
      const editActions = `
        <div class="row-actions">
          <button class="small-btn small-secondary" data-action="toggle" data-id="${item.id}">Toggle Charge</button>
          <button class="small-btn small-secondary" data-action="rename" data-id="${item.id}">Quick Edit</button>
          <button class="small-btn small-danger" data-action="delete" data-id="${item.id}">Delete</button>
        </div>
      `;

      return `
        <tr>
          <td>${escapeHtml(item.number)}</td>
          <td>${escapeHtml(item.name)}</td>
          <td>${escapeHtml(item.assignedTo || "-")}</td>
          <td><span class="charge-pill ${chargedClass}">${chargedText}</span></td>
          <td>${escapeHtml(item.notes || "-")}</td>
          <td>${isEditor() ? editActions : readOnlyActions}</td>
        </tr>
      `;
    })
    .join("");

  applyStatsToUi();
}

async function loadUserRole(uid) {
  const userDocRef = doc(db, "users", uid);
  const snapshot = await getDoc(userDocRef);

  if (!snapshot.exists()) {
    currentRole = "guest";
    return;
  }

  const data = snapshot.data();
  currentRole = data.role || "guest";
}

async function registerUser() {
  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();

  if (!email || !password) {
    setStatus(authStatus, "Enter email and password first.", true);
    return;
  }

  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, "users", credential.user.uid), {
      email,
      role: "guest",
      createdAt: serverTimestamp(),
    }, { merge: true });

    setStatus(authStatus, "Account created. Your role is guest until you change it in Firestore.");
  } catch (error) {
    setStatus(authStatus, error.message, true);
  }
}

async function loginUser() {
  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();

  if (!email || !password) {
    setStatus(authStatus, "Enter email and password first.", true);
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
    setStatus(authStatus, "Logged in.");
  } catch (error) {
    setStatus(authStatus, error.message, true);
  }
}

async function saveStats() {
  if (!isEditor()) {
    setStatus(statsStatus, "You do not have permission to edit stats.", true);
    return;
  }

  try {
    const payload = {
      totalComputers: Number(totalComputersInput.value) || 0,
      chargingCables: Number(chargingCablesInput.value) || 0,
      studentsToday: Number(studentsTodayInput.value) || 0,
      updatedAt: serverTimestamp(),
      updatedBy: currentUser?.email || "unknown",
    };

    await setDoc(statsDocRef, payload, { merge: true });
    setStatus(statsStatus, "Stats saved.");
  } catch (error) {
    setStatus(statsStatus, error.message, true);
  }
}

async function addComputer() {
  if (!isEditor()) {
    setStatus(computerStatus, "You do not have permission to add computers.", true);
    return;
  }

  const number = Number(computerNumberInput.value);
  const name = computerNameInput.value.trim();

  if (!number || !name) {
    setStatus(computerStatus, "Computer number and name are required.", true);
    return;
  }

  try {
    await addDoc(computersColRef, {
      number,
      name,
      assignedTo: computerAssignedToInput.value.trim(),
      charged: computerChargedInput.value === "true",
      notes: computerNotesInput.value.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: currentUser?.email || "unknown",
    });

    clearComputerForm();
    setStatus(computerStatus, "Computer added.");
  } catch (error) {
    setStatus(computerStatus, error.message, true);
  }
}

async function handleTableClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button || !isEditor()) return;

  const action = button.dataset.action;
  const id = button.dataset.id;
  const item = computers.find((computer) => computer.id === id);

  if (!item) return;

  try {
    if (action === "toggle") {
      await updateDoc(doc(db, "appData", "main", "computers", id), {
        charged: !item.charged,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser?.email || "unknown",
      });
    }

    if (action === "rename") {
      const name = window.prompt("New computer name:", item.name);
      if (name === null) return;

      const assignedTo = window.prompt("Assigned to:", item.assignedTo || "") ?? "";
      const notes = window.prompt("Notes:", item.notes || "") ?? "";

      await updateDoc(doc(db, "appData", "main", "computers", id), {
        name: name.trim() || item.name,
        assignedTo: assignedTo.trim(),
        notes: notes.trim(),
        updatedAt: serverTimestamp(),
        updatedBy: currentUser?.email || "unknown",
      });
    }

    if (action === "delete") {
      const confirmed = window.confirm(`Delete ${item.name}?`);
      if (!confirmed) return;

      await deleteDoc(doc(db, "appData", "main", "computers", id));
    }
  } catch (error) {
    setStatus(computerStatus, error.message, true);
  }
}

function attachLiveListeners() {
  onSnapshot(statsDocRef, (snapshot) => {
    statsData = snapshot.exists()
      ? {
          totalComputers: snapshot.data().totalComputers || 0,
          chargingCables: snapshot.data().chargingCables || 0,
          studentsToday: snapshot.data().studentsToday || 0,
        }
      : { totalComputers: 0, chargingCables: 0, studentsToday: 0 };

    applyStatsToUi();
  });

  onSnapshot(query(computersColRef, orderBy("number", "asc")), (snapshot) => {
    computers = snapshot.docs.map((docItem) => ({
      id: docItem.id,
      ...docItem.data(),
    }));

    renderComputers();
  });
}

guestBtn.addEventListener("click", async () => {
  guestMode = true;
  if (auth.currentUser) {
    await signOut(auth);
  }
  currentUser = null;
  currentRole = "guest";
  setStatus(authStatus, "Guest mode enabled.");
  refreshPermissionsUi();
});

logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  guestMode = true;
  currentUser = null;
  currentRole = "guest";
  setStatus(authStatus, "Logged out.");
  refreshPermissionsUi();
});

loginBtn.addEventListener("click", loginUser);
registerBtn.addEventListener("click", registerUser);
saveStatsBtn.addEventListener("click", saveStats);
addComputerBtn.addEventListener("click", addComputer);
searchInput.addEventListener("input", renderComputers);
computersTableBody.addEventListener("click", handleTableClick);
passwordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") loginUser();
});

onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  if (user) {
    guestMode = false;
    try {
      await loadUserRole(user.uid);
    } catch (error) {
      currentRole = "guest";
      setStatus(authStatus, `Signed in, but role lookup failed: ${error.message}`, true);
    }
  } else {
    currentRole = guestMode ? "guest" : "guest";
  }

  refreshPermissionsUi();
});

attachLiveListeners();
refreshPermissionsUi();
applyStatsToUi();
