// app.js - GSS HUB Controller Logic

// ================= GLOBAL APP STATE =================
let currentUser = null;
let appSettings = {};
let trackingSimInterval = null;
let isTrackingSimActive = false;
let simulationStep = 0;
let liveMap = null;
let dashMap = null;
let mapMarkers = {};
let dashMapMarkers = {};
let notifications = [];
let cameraMode = 'in'; // 'in' or 'out'
let videoStream = null;

// Mock Profile Selfies for fallback mode
const MOCK_SELFIES = {
  worker1: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=300",
  worker2: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=300"
};

// ================= INITIALIZATION & ROUTING =================
document.addEventListener("DOMContentLoaded", () => {
  // Initialize Lucide icons
  lucide.createIcons();
  
  // Load settings
  appSettings = JSON.parse(localStorage.getItem("gss_settings")) || {};
  
  // Real-time Clock loop (Runs every second)
  startSystemClock();

  // Check session storage for existing login
  const sessionUser = sessionStorage.getItem("gss_current_user");
  if (sessionUser) {
    currentUser = JSON.parse(sessionUser);
    setupAuthenticatedUser();
  } else {
    // Show login page
    document.getElementById("authPortal").style.display = "flex";
    document.getElementById("appShell").style.display = "none";
  }

  // Prepopulate settings forms
  loadSettingsIntoForm();
});

// Start Header and widget clock
function startSystemClock() {
  setInterval(() => {
    const now = new Date();
    
    // Formatting clock time
    const timeStr = now.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    }) + " WIB";
    
    const dateStr = now.toLocaleDateString("id-ID", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });

    // Update Header Clock
    const clockEl = document.getElementById("clockTime");
    if (clockEl) clockEl.innerText = timeStr;

    // Update Dashboard Widget clock
    const widgetClockEl = document.getElementById("widgetClock");
    if (widgetClockEl) widgetClockEl.innerText = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    
    const widgetDateEl = document.getElementById("widgetDate");
    if (widgetDateEl) widgetDateEl.innerText = dateStr;

    // Update Attendance Page clock
    const attClockEl = document.getElementById("attClock");
    if (attClockEl) attClockEl.innerText = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    
    const attDateEl = document.getElementById("attDate");
    if (attDateEl) attDateEl.innerText = dateStr;

    // Tick notifications overlay if camera modal is visible
    if (document.getElementById("cameraModal").style.display === "flex") {
      const liveTimeEl = document.getElementById("liveWatermarkTime");
      if (liveTimeEl) liveTimeEl.innerText = `TIME: ${timeStr}`;
      const liveDateEl = document.getElementById("liveWatermarkDate");
      if (liveDateEl) liveDateEl.innerText = `DATE: ${dateStr}`;
    }

    // --- System Scheduler (07:45 & 17:00 reminders) ---
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();

    // 07:45:00 WIB check-in notification trigger
    if (hours === 7 && minutes === 45 && seconds === 0) {
      triggerReminder("check-in");
    }

    // 17:00:00 WIB clock-out notification trigger
    if (hours === 17 && minutes === 0 && seconds === 0) {
      triggerReminder("check-out");
    }

  }, 1000);
}

// Trigger in-app & toast warnings at scheduled times
function triggerReminder(type) {
  if (!currentUser) return;
  
  // Interns/Employees receive check-in / check-out alerts
  const isTargetActor = currentUser.role === "Karyawan" || currentUser.role === "Magang/PKL";
  if (!isTargetActor) return;

  const todayStr = getTodayString();
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const todayLog = logs.find(l => l.userId === currentUser.id && l.date === todayStr);

  if (type === "check-in") {
    // If not clocked in yet
    if (!todayLog || !todayLog.clockIn) {
      addNotification("Pemberitahuan Absensi", "Batas waktu absensi masuk jam 08:00 WIB. Segera lakukan Clock-In!", "late");
      playNotificationSound();
    }
  } else if (type === "check-out") {
    // If clocked in but not clocked out yet
    if (todayLog && todayLog.clockIn && !todayLog.clockOut) {
      addNotification("Pemberitahuan Pulang", "Jam kerja normal telah berakhir (17:00 WIB). Silakan lakukan Clock-Out.", "info");
      playNotificationSound();
    }
  }
}

// Helper: Today's date in YYYY-MM-DD
function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// ================= AUTHENTICATION HANDLERS =================
function fillQuickLogin(role) {
  const emailInput = document.getElementById("loginEmail");
  const passInput = document.getElementById("loginPassword");
  
  if (role === 'admin') {
    emailInput.value = "admin@gss.com";
  } else if (role === 'manager') {
    emailInput.value = "manager@gss.com";
  } else if (role === 'karyawan') {
    emailInput.value = "karyawan@gss.com";
  } else if (role === 'magang') {
    emailInput.value = "magang@gss.com";
  }
  passInput.value = "123";
}

function handleLogin(e) {
  e.preventDefault();
  const identifier = document.getElementById("loginEmail").value.trim().toLowerCase();
  const password = document.getElementById("loginPassword").value;

  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  const foundUser = users.find(u => 
    (u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier) && 
    u.password === password
  );

  if (!foundUser) {
    showToast("Email/Username atau Password salah!", "danger");
    return;
  }

  if (foundUser.status !== "Active") {
    showToast("Akun Anda telah dinonaktifkan oleh administrator.", "danger");
    return;
  }

  currentUser = foundUser;
  sessionStorage.setItem("gss_current_user", JSON.stringify(currentUser));
  
  showToast(`Selamat datang kembali, ${currentUser.fullName}!`, "success");
  
  // Transition views
  document.getElementById("authPortal").classList.add("animate-fade");
  setTimeout(() => {
    document.getElementById("authPortal").style.display = "none";
    document.getElementById("appShell").style.display = "flex";
    document.getElementById("authPortal").classList.remove("animate-fade");
    setupAuthenticatedUser();
  }, 200);
}

function handleLogout() {
  // Clear simulation
  stopTrackingSimulation();
  
  // Remove session state
  sessionStorage.removeItem("gss_current_user");
  currentUser = null;

  // Clear map instances
  if (liveMap) { liveMap.remove(); liveMap = null; }
  if (dashMap) { dashMap.remove(); dashMap = null; }
  mapMarkers = {};
  dashMapMarkers = {};

  showToast("Anda telah keluar dari aplikasi.", "info");

  document.getElementById("appShell").style.display = "none";
  document.getElementById("authPortal").style.display = "flex";
  
  // Clear forms
  document.getElementById("loginForm").reset();
}

function setupAuthenticatedUser() {
  // Update Profile details in Sidebar
  document.getElementById("userAvatar").src = currentUser.avatar;
  document.getElementById("userName").innerText = currentUser.fullName;
  
  const roleBadge = document.getElementById("userRoleBadge");
  roleBadge.innerText = currentUser.role;
  
  // Apply Role-Based Access Control styling on elements
  const currentRole = currentUser.role;
  
  // Show/Hide sidebar links according to role permissions
  const menuItems = document.querySelectorAll(".sidebar-menu .menu-item");
  menuItems.forEach(item => {
    const rolesAllowed = item.getAttribute("data-roles");
    if (rolesAllowed) {
      const rolesArr = rolesAllowed.split(",");
      if (rolesArr.includes(currentRole)) {
        item.style.display = "flex";
      } else {
        item.style.display = "none";
      }
    } else {
      item.style.display = "flex"; // Default visible items
    }
  });

  // Role adjustment on leave widget
  const leaveWidget = document.getElementById("leaveApplicationCard");
  if (leaveWidget) {
    const leaveRoles = leaveWidget.getAttribute("data-roles").split(",");
    leaveWidget.style.display = leaveRoles.includes(currentRole) ? "block" : "none";
  }

  // Load dashboards based on role
  switchTab("dashboard");
  
  // Push an initial login notification
  addNotification("Sesi Login Baru", `Berhasil masuk sebagai ${currentUser.fullName} (${currentRole})`, "info");
}

// ================= ROUTING & TAB NAVIGATION =================
function switchTab(tabId) {
  // Remove active from all tabs & links
  document.querySelectorAll(".page-tab").forEach(tab => tab.classList.remove("active"));
  document.querySelectorAll(".menu-item").forEach(link => link.classList.remove("active"));

  // Make active
  const targetTab = document.getElementById(`tab-${tabId}`);
  const targetLink = document.getElementById(`nav-${tabId}`);
  
  if (targetTab) targetTab.classList.add("active");
  if (targetLink) targetLink.classList.add("active");

  // Adjust UI Page title
  const titles = {
    dashboard: "Dasbor Utama",
    attendance: "Presensi Harian",
    tracking: "Peta Live Lapangan",
    users: "Manajemen Staf & Akun",
    reports: "Rekapitulasi Kehadiran Bulanan",
    settings: "Pengaturan Parameter"
  };
  document.getElementById("pageTitle").innerText = titles[tabId] || "GSS HUB";

  // Trigger tab-specific loaders
  if (tabId === "dashboard") {
    loadDashboardData();
  } else if (tabId === "attendance") {
    loadAttendanceData();
  } else if (tabId === "tracking") {
    setTimeout(initLiveTrackingMap, 100);
  } else if (tabId === "users") {
    renderUsersTable();
  } else if (tabId === "reports") {
    setupReportsFilter();
  }

  // Close mobile sidebar if open
  document.getElementById("appSidebar").classList.remove("open");
}

function toggleSidebar() {
  document.getElementById("appSidebar").classList.toggle("open");
}

// ================= DASHBOARD LAYOUT & RENDERERS =================
function loadDashboardData() {
  const statsGrid = document.getElementById("statsGrid");
  const role = currentUser.role;

  // Clear role-specific boxes
  document.getElementById("dashLiveMapCard").style.display = "none";
  document.getElementById("dashClockCard").style.display = "none";
  document.getElementById("dashBonusCard").style.display = "none";

  // Fetch data
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const todayStr = getTodayString();
  const todayLogs = logs.filter(l => l.date === todayStr);

  let statsHTML = "";

  if (role === "Admin" || role === "Manager") {
    // Show map
    document.getElementById("dashLiveMapCard").style.display = "block";
    setTimeout(initDashboardMiniMap, 100);

    // Calculate Admin stats
    const totalStaff = users.filter(u => u.role !== "Admin").length;
    const hadirCount = todayLogs.filter(l => l.status === "Hadir" || l.status === "Lambat").length;
    const lambatCount = todayLogs.filter(l => l.status === "Lambat").length;
    const leaveCount = todayLogs.filter(l => l.status === "Izin" || l.status === "Sakit").length;

    statsHTML = `
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Total Staf Terdaftar</span>
          <span class="stat-value">${totalStaff} Orang</span>
        </div>
        <div class="stat-icon primary"><i data-lucide="users-2"></i></div>
      </div>
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Hadir Hari Ini</span>
          <span class="stat-value">${hadirCount} Staf</span>
        </div>
        <div class="stat-icon success"><i data-lucide="user-check"></i></div>
      </div>
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Terlambat Datang</span>
          <span class="stat-value">${lambatCount} Orang</span>
        </div>
        <div class="stat-icon warning"><i data-lucide="user-x"></i></div>
      </div>
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Izin / Sakit</span>
          <span class="stat-value">${leaveCount} Staf</span>
        </div>
        <div class="stat-icon info"><i data-lucide="ambulance"></i></div>
      </div>
    `;
  } else {
    // Employee & Intern: Show check-in widget
    document.getElementById("dashClockCard").style.display = "block";
    
    // Show Bonus card if Employee (Karyawan), hide if Intern
    if (role === "Karyawan") {
      document.getElementById("dashBonusCard").style.display = "block";
      updateBonusWidget();
    }

    // Get personal stats for current month
    const personalLogs = logs.filter(l => l.userId === currentUser.id);
    const totalPresent = personalLogs.filter(l => l.status === "Hadir" || l.status === "Lambat").length;
    const totalLate = personalLogs.filter(l => l.status === "Lambat").length;
    const totalLeave = personalLogs.filter(l => l.status === "Izin" || l.status === "Sakit").length;
    
    // Sum overtime
    let totalOT = 0;
    personalLogs.forEach(l => {
      if (l.overtime) totalOT += parseFloat(l.overtime);
    });

    statsHTML = `
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Total Kehadiran</span>
          <span class="stat-value">${totalPresent} Hari</span>
        </div>
        <div class="stat-icon success"><i data-lucide="check-square"></i></div>
      </div>
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Terlambat Datang</span>
          <span class="stat-value">${totalLate} Kali</span>
        </div>
        <div class="stat-icon warning"><i data-lucide="alarm-clock"></i></div>
      </div>
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Total Lembur</span>
          <span class="stat-value">${totalOT.toFixed(1)} Jam</span>
        </div>
        <div class="stat-icon primary"><i data-lucide="piggy-bank"></i></div>
      </div>
      <div class="stat-card">
        <div class="stat-info">
          <span class="stat-label">Jumlah Izin/Sakit</span>
          <span class="stat-value">${totalLeave} Hari</span>
        </div>
        <div class="stat-icon info"><i data-lucide="notepad-text"></i></div>
      </div>
    `;

    // Adjust button text and state based on presence
    updateDashboardClockBtnState();
  }

  statsGrid.innerHTML = statsHTML;
  lucide.createIcons();

  // Populate tables
  renderRecentLogsTable();
  renderActivityFeedPanel();
}

function updateBonusWidget() {
  const currentDays = currentUser.currentBonusDays || 0;
  const targetDays = currentUser.bonusTargetDays || 20;
  const percentage = Math.min((currentDays / targetDays) * 100, 100);

  document.getElementById("bonusProgressText").innerText = `${currentDays} / ${targetDays} Hari Terpenuhi`;
  document.getElementById("bonusProgressBar").style.width = `${percentage}%`;
}

function updateDashboardClockBtnState() {
  const btn = document.getElementById("widgetClockBtn");
  const text = document.getElementById("widgetClockBtnText");
  const label = document.getElementById("widgetStatusLabel");
  
  const todayStr = getTodayString();
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const todayLog = logs.find(l => l.userId === currentUser.id && l.date === todayStr);

  if (!btn) return;

  if (!todayLog) {
    text.innerText = "Absen Masuk";
    label.innerHTML = `<span style="color: var(--danger); font-weight: 600;">Belum Hadir</span>`;
    btn.style.background = "linear-gradient(135deg, var(--primary) 0%, #ea580c 100%)";
    btn.disabled = false;
  } else if (todayLog.clockIn && !todayLog.clockOut) {
    text.innerText = "Absen Pulang";
    label.innerHTML = `Hadir (Masuk: <strong>${todayLog.clockIn}</strong>)`;
    btn.style.background = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
    btn.disabled = false;
  } else if (todayLog.clockIn && todayLog.clockOut) {
    text.innerText = "Selesai Kerja";
    label.innerHTML = `Selesai (Masuk: <strong>${todayLog.clockIn}</strong>, Pulang: <strong>${todayLog.clockOut}</strong>)`;
    btn.style.background = "linear-gradient(135deg, #475569 0%, #334155 100%)";
    btn.disabled = true;
    btn.style.boxShadow = "none";
    btn.style.animation = "none";
  } else if (todayLog.status === "Izin" || todayLog.status === "Sakit") {
    text.innerText = "Izin Aktif";
    label.innerHTML = `Status: <strong>${todayLog.status}</strong> (${todayLog.notes || ""})`;
    btn.style.background = "linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)";
    btn.disabled = true;
    btn.style.boxShadow = "none";
    btn.style.animation = "none";
  }
}

function renderRecentLogsTable() {
  const tbody = document.getElementById("recentLogsTable");
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  
  // Sort logs by date desc, then by clockIn desc
  const sortedLogs = [...logs].sort((a,b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.clockIn || "").localeCompare(a.clockIn || "");
  });

  // Filter logs according to role
  let displayLogs = [];
  if (currentUser.role === "Admin") {
    displayLogs = sortedLogs.slice(0, 5); // Show latest 5 global
  } else if (currentUser.role === "Manager") {
    // Show only users in manager's division
    const divUsers = users.filter(u => u.division === currentUser.division).map(u => u.id);
    displayLogs = sortedLogs.filter(l => divUsers.includes(l.userId)).slice(0, 5);
  } else {
    // Karyawan / Magang: Show only own logs
    displayLogs = sortedLogs.filter(l => l.userId === currentUser.id).slice(0, 5);
  }

  if (displayLogs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Belum ada log aktivitas presensi terbaru.</td></tr>`;
    return;
  }

  tbody.innerHTML = displayLogs.map(log => {
    const user = users.find(u => u.id === log.userId) || { fullName: "Unknown Staf", role: "Staf", avatar: "", division: "" };
    const dateFormatted = formatDateString(log.date);
    const clockInVal = log.clockIn || "-";
    const clockOutVal = log.clockOut || "-";
    const duration = log.workDuration ? `${log.workDuration} Jam` : "-";
    const statusClass = log.status.toLowerCase();
    
    let photoHTML = "-";
    if (log.photoIn) {
      photoHTML = `<img src="${log.photoIn}" alt="Selfie" class="photo-thumb" onclick="viewPhotoLightbox('${log.photoIn}')">`;
    }

    return `
      <tr>
        <td>
          <div class="avatar-cell">
            <img src="${user.avatar || 'https://via.placeholder.com/100'}" alt="">
            <div class="name-details">
              <strong>${user.fullName}</strong>
              <span>${user.role} (${user.division})</span>
            </div>
          </div>
        </td>
        <td>${dateFormatted}</td>
        <td><strong>${clockInVal}</strong></td>
        <td><strong>${clockOutVal}</strong></td>
        <td>${duration}</td>
        <td>
          <span class="status-badge ${statusClass}">
            ${log.status}
          </span>
        </td>
        <td>${photoHTML}</td>
      </tr>
    `;
  }).join("");
}

function renderActivityFeedPanel() {
  const panel = document.getElementById("activityFeedPanel");
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  
  // Generate a chronological feed of recent check-ins
  const recentCheckins = logs
    .filter(l => l.clockIn)
    .sort((a,b) => b.date.localeCompare(a.date) || b.clockIn.localeCompare(a.clockIn))
    .slice(0, 8);

  if (recentCheckins.length === 0) {
    panel.innerHTML = `<div class="notif-dropdown-empty">Belum ada pengumuman atau aktivitas tercatat.</div>`;
    return;
  }

  panel.innerHTML = recentCheckins.map(log => {
    const user = users.find(u => u.id === log.userId) || { fullName: "Staf" };
    const dateFormatted = formatDateString(log.date);
    
    let activityText = `${user.fullName} melakukan <strong>Clock-In</strong> masuk kerja.`;
    let isLate = log.status === "Lambat";
    if (log.clockOut) {
      activityText = `${user.fullName} melakukan <strong>Clock-Out</strong> pulang kerja.`;
    }

    return `
      <div style="display: flex; gap: 12px; font-size: 12px; background: rgba(255,255,255,0.02); padding: 10px; border-radius: var(--radius-sm); border: 1px solid var(--border-color);">
        <div style="width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; background-color: ${isLate ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)'}; color: ${isLate ? 'var(--warning)' : 'var(--success)'};">
          <i data-lucide="${log.clockOut ? 'log-out' : 'log-in'}" style="width: 12px; height: 12px;"></i>
        </div>
        <div>
          <div>${activityText}</div>
          <div style="font-size: 10px; color: var(--text-muted); margin-top: 3px;">
            ${dateFormatted} pukul ${log.clockOut || log.clockIn} WIB ${isLate ? '(Terlambat)' : ''}
          </div>
        </div>
      </div>
    `;
  }).join("");
  lucide.createIcons();
}

// ================= PRESENSI HARIAN TAB (CLOCK IN/OUT) =================
function loadAttendanceData() {
  updateDashboardClockBtnState(); // Synchronize buttons
  
  // Configure status label in the Attendance page
  const label = document.getElementById("attStatusLabel");
  const todayStr = getTodayString();
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const todayLog = logs.find(l => l.userId === currentUser.id && l.date === todayStr);

  const btnIn = document.getElementById("attClockInBtn");
  const btnOut = document.getElementById("attClockOutBtn");

  if (!todayLog) {
    label.innerHTML = `<span style="color: var(--danger); font-weight:600;">Belum Hadir</span>`;
    btnIn.disabled = false;
    btnOut.disabled = true;
    btnIn.style.opacity = "1";
    btnOut.style.opacity = "0.5";
  } else if (todayLog.clockIn && !todayLog.clockOut) {
    label.innerHTML = `Masuk pukul <strong>${todayLog.clockIn}</strong> (${todayLog.status})`;
    btnIn.disabled = true;
    btnOut.disabled = false;
    btnIn.style.opacity = "0.5";
    btnOut.style.opacity = "1";
    btnOut.style.background = "linear-gradient(135deg, var(--primary) 0%, #ea580c 100%)";
  } else if (todayLog.clockIn && todayLog.clockOut) {
    label.innerHTML = `Selesai (Masuk: <strong>${todayLog.clockIn}</strong>, Pulang: <strong>${todayLog.clockOut}</strong>)`;
    btnIn.disabled = true;
    btnOut.disabled = true;
    btnIn.style.opacity = "0.5";
    btnOut.style.opacity = "0.5";
  } else if (todayLog.status === "Izin" || todayLog.status === "Sakit") {
    label.innerHTML = `Izin Aktif: <strong>${todayLog.status}</strong> (${todayLog.notes})`;
    btnIn.disabled = true;
    btnOut.disabled = true;
    btnIn.style.opacity = "0.5";
    btnOut.style.opacity = "0.5";
  }
}

function openCameraModal(mode = 'in') {
  cameraMode = mode;
  document.getElementById("cameraModal").style.display = "flex";
  document.getElementById("cameraModalTitle").innerText = mode === 'in' ? "Verifikasi Wajah - Absen Masuk" : "Verifikasi Wajah - Absen Pulang";
  
  // Geolocation trigger
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        document.getElementById("liveWatermarkGps").innerText = `GPS: Lintang: ${lat}, Bujur: ${lng}`;
      },
      (err) => {
        console.warn("Unable to retrieve GPS actual coordinate. Using Monas mock.", err);
        document.getElementById("liveWatermarkGps").innerText = `GPS (Sim): Lintang: -6.175392, Bujur: 106.827153`;
      }
    );
  } else {
    document.getElementById("liveWatermarkGps").innerText = `GPS (Sim): Lintang: -6.175392, Bujur: 106.827153`;
  }

  // Access hardware Camera stream
  const video = document.getElementById("webcamVideo");
  navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } })
    .then(stream => {
      videoStream = stream;
      video.srcObject = stream;
      video.style.display = "block";
      document.getElementById("cameraFallback").style.display = "none";
    })
    .catch(err => {
      console.warn("Camera hardware access rejected or unavailable. Loading fallback simulation.", err);
      video.style.display = "none";
      document.getElementById("cameraFallback").style.display = "block";
      updateMockCameraPreview();
    });
}

function updateMockCameraPreview() {
  const selection = document.getElementById("mockSelfieSelect").value;
  const viewport = document.querySelector(".camera-viewport");
  
  // Remove existing fallback image if any
  let oldImg = document.getElementById("fallbackPreviewImg");
  if (oldImg) oldImg.remove();

  const img = document.createElement("img");
  img.id = "fallbackPreviewImg";
  img.src = MOCK_SELFIES[selection];
  img.style.width = "100%";
  img.style.height = "100%";
  img.style.objectFit = "cover";
  img.style.position = "absolute";
  img.style.top = "0";
  img.style.left = "0";
  viewport.appendChild(img);
}

function closeCameraModal() {
  document.getElementById("cameraModal").style.display = "none";
  
  // Stop webcam streaming
  if (videoStream) {
    videoStream.getTracks().forEach(track => track.stop());
    videoStream = null;
  }
  
  const video = document.getElementById("webcamVideo");
  video.srcObject = null;
  
  const fallbackImg = document.getElementById("fallbackPreviewImg");
  if (fallbackImg) fallbackImg.remove();
}

function captureSelfie() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");

  const video = document.getElementById("webcamVideo");
  const fallbackImg = document.getElementById("fallbackPreviewImg");

  // Draw core photo
  if (video && video.style.display !== "none") {
    ctx.drawImage(video, 0, 0, 640, 480);
  } else if (fallbackImg) {
    // Draw the mock Unsplash portrait to Canvas synchronously
    // If external Unsplash blocks canvas read due to CORS, handle fallback elegantly
    const imgEl = new Image();
    imgEl.crossOrigin = "anonymous";
    imgEl.src = fallbackImg.src;
    imgEl.onload = () => {
      ctx.drawImage(imgEl, 0, 0, 640, 480);
      drawWatermarkOnCanvas(canvas, ctx);
      saveLogRecord(canvas.toDataURL("image/jpeg"));
    };
    imgEl.onerror = () => {
      // Create a solid fallback avatar
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = "rgba(249, 115, 22, 0.4)";
      ctx.beginPath();
      ctx.arc(320, 200, 100, 0, Math.PI * 2);
      ctx.fill();
      drawWatermarkOnCanvas(canvas, ctx);
      saveLogRecord(canvas.toDataURL("image/jpeg"));
    };
    return; // Returns asynchronously
  } else {
    // Draw solid placeholder
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, 640, 480);
  }

  drawWatermarkOnCanvas(canvas, ctx);
  saveLogRecord(canvas.toDataURL("image/jpeg"));
}

function drawWatermarkOnCanvas(canvas, ctx) {
  // Render watermark visual overlay
  const now = new Date();
  const timeStr = now.toLocaleTimeString("id-ID") + " WIB";
  const dateStr = now.toLocaleDateString("id-ID", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
  
  const gpsText = document.getElementById("liveWatermarkGps").innerText;

  // Background box for text readability
  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  ctx.fillRect(0, 400, 640, 80);

  ctx.fillStyle = "#f97316"; // GSS Orange
  ctx.font = "bold 16px Outfit, monospace";
  ctx.fillText(gpsText, 20, 428);

  ctx.fillStyle = "#ffffff";
  ctx.font = "14px Outfit, monospace";
  ctx.fillText(`WAKTU : ${dateStr} ${timeStr}`, 20, 458);
}

function saveLogRecord(watermarkedPhotoUrl) {
  closeCameraModal();

  const todayStr = getTodayString();
  const now = new Date();
  const timeStr = now.toLocaleTimeString("id-ID", { hour12: false });
  
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  let logIndex = logs.findIndex(l => l.userId === currentUser.id && l.date === todayStr);

  // Office schedule boundary check
  const workStartStr = appSettings.workStartHour || "08:00";
  const workEndStr = appSettings.workEndHour || "17:00";
  
  const actualTimeSec = convertTimeToSeconds(timeStr);
  const schedStartSec = convertTimeToSeconds(workStartStr);

  if (cameraMode === 'in') {
    const isLate = actualTimeSec > schedStartSec;
    const newLog = {
      id: `L-${currentUser.id}-${Date.now()}`,
      userId: currentUser.id,
      date: todayStr,
      status: isLate ? "Lambat" : "Hadir",
      clockIn: timeStr,
      clockOut: null,
      workDuration: null,
      overtime: null,
      photoIn: watermarkedPhotoUrl,
      photoOut: null,
      gpsIn: { lat: appSettings.officeLat, lng: appSettings.officeLng }
    };
    
    if (logIndex > -1) {
      logs[logIndex] = newLog;
    } else {
      logs.push(newLog);
    }

    // Increment Employee's bonus day counter if present on time
    if (!isLate && currentUser.role === "Karyawan") {
      incrementEmployeeBonusProgress();
    }

    showToast(isLate ? "Clock-In berhasil! Anda terlambat." : "Clock-In berhasil tepat waktu!", isLate ? "warning" : "success");
    addNotification("Kehadiran Baru", `${currentUser.fullName} melakukan Clock-In pukul ${timeStr} (${isLate ? 'Terlambat' : 'Tepat Waktu'})`, isLate ? "late" : "info");
  } else {
    // Clock-Out flow
    if (logIndex === -1) {
      showToast("Gagal Clock-Out! Anda belum Clock-In hari ini.", "danger");
      return;
    }

    const log = logs[logIndex];
    log.clockOut = timeStr;
    log.photoOut = watermarkedPhotoUrl;
    log.gpsOut = { lat: appSettings.officeLat, lng: appSettings.officeLng };

    // Duration calculation
    const inSec = convertTimeToSeconds(log.clockIn);
    const outSec = convertTimeToSeconds(timeStr);
    const durHours = (outSec - inSec) / 3600;
    log.workDuration = durHours.toFixed(2);

    // Overtime calculation (Hours worked past 17:00 / config target)
    const schedEndSec = convertTimeToSeconds(workEndStr);
    if (outSec > schedEndSec && currentUser.role === "Karyawan") {
      const otHours = (outSec - schedEndSec) / 3600;
      log.overtime = otHours.toFixed(2);
      showToast(`Clock-Out berhasil! Terhitung lembur ${log.overtime} jam.`, "success");
    } else {
      showToast("Clock-Out berhasil! Sampai jumpa besok.", "success");
    }

    logs[logIndex] = log;
    addNotification("Kepulangan Staf", `${currentUser.fullName} melakukan Clock-Out pukul ${timeStr}. Durasi: ${log.workDuration} jam`, "info");
  }

  // Update storage & refresh page data
  localStorage.setItem("gss_logs", JSON.stringify(logs));
  loadDashboardData();
  loadAttendanceData();
}

function incrementEmployeeBonusProgress() {
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  const uIndex = users.findIndex(u => u.id === currentUser.id);
  if (uIndex > -1) {
    const userObj = users[uIndex];
    userObj.currentBonusDays = (userObj.currentBonusDays || 0) + 1;
    users[uIndex] = userObj;
    localStorage.setItem("gss_users", JSON.stringify(users));
    currentUser = userObj;
    sessionStorage.setItem("gss_current_user", JSON.stringify(currentUser));
  }
}

function handleLeaveSubmission(e) {
  e.preventDefault();
  const type = document.getElementById("leaveType").value;
  const notes = document.getElementById("leaveNotes").value.trim();

  if (!type || !notes) return;

  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const todayStr = getTodayString();
  
  // Check if already clocked in today
  const existingLog = logs.find(l => l.userId === currentUser.id && l.date === todayStr);
  if (existingLog && existingLog.clockIn) {
    showToast("Anda sudah terdaftar hadir hari ini. Tidak dapat mengajukan izin.", "danger");
    return;
  }

  const newLeaveLog = {
    id: `L-${currentUser.id}-${Date.now()}`,
    userId: currentUser.id,
    date: todayStr,
    status: type, // "Sakit" or "Izin"
    clockIn: null,
    clockOut: null,
    workDuration: null,
    overtime: null,
    notes: notes,
    photoIn: null,
    photoOut: null
  };

  // Remove duplicate logs if any and push new
  const cleanLogs = logs.filter(l => !(l.userId === currentUser.id && l.date === todayStr));
  cleanLogs.push(newLeaveLog);
  localStorage.setItem("gss_logs", JSON.stringify(cleanLogs));

  document.getElementById("leaveForm").reset();
  showToast(`Pengajuan ${type} berhasil dikirim!`, "success");
  
  addNotification("Pengajuan Absen", `${currentUser.fullName} izin absen (${type}): ${notes}`, "info");

  loadDashboardData();
  loadAttendanceData();
}

// Helper: Convert time string "HH:MM:SS" to seconds
function convertTimeToSeconds(timeStr) {
  if (!timeStr) return 0;
  const parts = timeStr.split(":");
  const hrs = parseInt(parts[0]) || 0;
  const mins = parseInt(parts[1]) || 0;
  const secs = parseInt(parts[2]) || 0;
  return hrs * 3600 + mins * 60 + secs;
}

// ================= LIVE TRACKING GEO-PETA =================
function initLiveTrackingMap() {
  if (liveMap) return;

  const lat = appSettings.officeLat || -6.175392;
  const lng = appSettings.officeLng || 106.827153;
  const radius = appSettings.radiusFence || 250;

  // Initialize interactive Leaflet map centered at HQ
  liveMap = L.map("liveTrackingMap", {
    zoomControl: true,
    attributionControl: false
  }).setView([lat, lng], 15);

  // Set Dark map theme tile layers
  L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 20
  }).addTo(liveMap);

  // Add HQ Marker
  const hqIcon = L.divIcon({
    html: `<div style="background-color: var(--primary); border: 2px solid #fff; border-radius: 50%; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: bold; box-shadow: var(--shadow-glow);"><i data-lucide="building-2" style="width: 12px; height: 12px;"></i></div>`,
    className: "hq-custom-icon",
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  });

  L.marker([lat, lng], { icon: hqIcon })
    .addTo(liveMap)
    .bindPopup(`<strong>${appSettings.officeName}</strong><br>Titik Presensi Geofence`)
    .openPopup();

  // Draw circular geofence boundary
  L.circle([lat, lng], {
    color: "var(--primary)",
    fillColor: "rgba(249, 115, 22, 0.1)",
    fillOpacity: 0.3,
    radius: radius
  }).addTo(liveMap);

  // Load initial active users markers
  updateLiveMapMarkers();
}

function initDashboardMiniMap() {
  if (dashMap) return;

  const lat = appSettings.officeLat || -6.175392;
  const lng = appSettings.officeLng || 106.827153;

  dashMap = L.map("dashLiveMap", {
    zoomControl: false,
    attributionControl: false
  }).setView([lat, lng], 14);

  L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 20
  }).addTo(dashMap);

  // Circular HQ fence
  L.circle([lat, lng], {
    color: "var(--primary)",
    fillColor: "rgba(249, 115, 22, 0.15)",
    radius: appSettings.radiusFence || 250
  }).addTo(dashMap);

  updateLiveMapMarkers();
}

function updateLiveMapMarkers() {
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  const todayStr = getTodayString();
  
  // Active employees are those clocked in today but not clocked out yet
  const activeLogs = logs.filter(l => l.date === todayStr && l.clockIn && !l.clockOut);

  // Filter if current user is Manager (only see their team)
  let visibleLogs = activeLogs;
  if (currentUser && currentUser.role === "Manager") {
    const teamUserIds = users.filter(u => u.division === currentUser.division).map(u => u.id);
    visibleLogs = activeLogs.filter(l => teamUserIds.includes(l.userId));
  }

  // Remove obsolete markers
  Object.keys(mapMarkers).forEach(uId => {
    if (!visibleLogs.find(l => l.userId === uId)) {
      if (liveMap && mapMarkers[uId]) liveMap.removeLayer(mapMarkers[uId]);
      if (dashMap && dashMapMarkers[uId]) dashMap.removeLayer(dashMapMarkers[uId]);
      delete mapMarkers[uId];
      delete dashMapMarkers[uId];
    }
  });

  // Plot or update current markers
  visibleLogs.forEach(log => {
    const userObj = users.find(u => u.id === log.userId) || { fullName: "Staf" };
    // Get latest simulated position or fallback to clock-in coordinate
    const lat = log.currentLat || log.gpsIn.lat;
    const lng = log.currentLng || log.gpsIn.lng;

    const popupContent = `
      <div style="font-family: 'Inter', sans-serif; font-size:12px; color: var(--bg-primary);">
        <h4 style="margin: 0 0 5px 0; font-family:'Outfit'; font-size:14px; font-weight:700;">${userObj.fullName}</h4>
        <strong>Role:</strong> ${userObj.role}<br>
        <strong>Masuk:</strong> ${log.clockIn}<br>
        <strong>Status:</strong> ${log.status}<br>
        <strong>Lokasi:</strong> ${log.currentPlace || "Dekat HQ"}
      </div>
    `;

    // Leaflet customized div markers with user profiles
    const markerHTML = `
      <div style="position: relative; width: 36px; height: 36px;">
        <span style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background: var(--primary-glow); animation: trackingPing 2s infinite;"></span>
        <img src="${userObj.avatar}" style="width: 32px; height: 32px; border-radius: 50%; border: 2px solid var(--primary); object-fit: cover; position: relative; z-index: 5;">
      </div>
    `;
    const userIcon = L.divIcon({
      html: markerHTML,
      className: "custom-user-marker",
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    });

    // Handle full Live Map
    if (liveMap) {
      if (mapMarkers[log.userId]) {
        mapMarkers[log.userId].setLatLng([lat, lng]);
      } else {
        mapMarkers[log.userId] = L.marker([lat, lng], { icon: userIcon })
          .addTo(liveMap)
          .bindPopup(popupContent);
      }
    }

    // Handle Dashboard Mini Map
    if (dashMap) {
      if (dashMapMarkers[log.userId]) {
        dashMapMarkers[log.userId].setLatLng([lat, lng]);
      } else {
        dashMapMarkers[log.userId] = L.marker([lat, lng], { icon: userIcon })
          .addTo(dashMap)
          .bindPopup(popupContent);
      }
    }
  });
}

function toggleTrackingSimulation() {
  const btn = document.getElementById("btnSimulateMovement");
  if (isTrackingSimActive) {
    stopTrackingSimulation();
    btn.innerHTML = `<i data-lucide="play"></i> Mulai Simulasi`;
    showToast("Simulasi pergerakan dinonaktifkan.", "info");
  } else {
    startTrackingSimulation();
    btn.innerHTML = `<i data-lucide="pause"></i> Hentikan Simulasi`;
    showToast("Simulasi pergerakan GPS aktif!", "success");
  }
  lucide.createIcons();
}

function startTrackingSimulation() {
  isTrackingSimActive = true;
  
  trackingSimInterval = setInterval(() => {
    const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
    const todayStr = getTodayString();
    
    // Cycle simulated coordinate points
    simulationStep = (simulationStep + 1) % 6; // 6 route positions
    
    let updatedAny = false;

    logs.forEach((log, idx) => {
      // Move only clocked-in users who have simulated routes defined
      if (log.date === todayStr && log.clockIn && !log.clockOut && LIVE_TRACKING_ROUTES[log.userId]) {
        const route = LIVE_TRACKING_ROUTES[log.userId];
        const currentCoord = route[simulationStep];
        
        log.currentLat = currentCoord.lat;
        log.currentLng = currentCoord.lng;
        log.currentPlace = currentCoord.place;
        
        logs[idx] = log;
        updatedAny = true;

        // Generate mock tracking alert toast occasionally
        if (Math.random() > 0.8 && currentUser.role === "Admin") {
          const userObj = JSON.parse(localStorage.getItem("gss_users")).find(u => u.id === log.userId);
          addNotification("Laporan Geofence", `${userObj.fullName} berpindah lokasi ke ${currentCoord.place}`, "info");
        }
      }
    });

    if (updatedAny) {
      localStorage.setItem("gss_logs", JSON.stringify(logs));
      updateLiveMapMarkers();
      renderRecentLogsTable();
    }
  }, 3500);
}

function stopTrackingSimulation() {
  isTrackingSimActive = false;
  if (trackingSimInterval) {
    clearInterval(trackingSimInterval);
    trackingSimInterval = null;
  }
}

// ================= USER CRUD MANAGEMENT =================
function renderUsersTable() {
  const tbody = document.getElementById("usersTableBody");
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];

  tbody.innerHTML = users.map(user => {
    const statusClass = user.status.toLowerCase() === 'active' ? 'hadir' : 'alpa';
    
    return `
      <tr>
        <td>
          <img src="${user.avatar || 'https://via.placeholder.com/100'}" alt="" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 1px solid var(--border-color);">
        </td>
        <td><strong>${user.fullName}</strong></td>
        <td>${user.email}</td>
        <td><code>${user.username}</code></td>
        <td>${user.division}</td>
        <td>
          <span class="role-badge" style="background-color: ${user.role === 'Admin' ? 'rgba(239,68,68,0.15)' : 'rgba(249,115,22,0.1)'}; color: ${user.role === 'Admin' ? '#f87171' : 'var(--primary)'}">
            ${user.role}
          </span>
        </td>
        <td>${user.phone}</td>
        <td>
          <div style="display: flex; gap: 8px;">
            <button class="btn-secondary btn-sm" onclick="editUser('${user.id}')" style="padding: 4px 8px;">
              <i data-lucide="edit-3" style="width: 13px; height: 13px;"></i>
            </button>
            <button class="btn-secondary btn-sm" onclick="deleteUser('${user.id}')" style="padding: 4px 8px; border-color: rgba(239,68,68,0.3); color: #ef4444;" ${user.id === currentUser.id ? 'disabled' : ''}>
              <i data-lucide="trash-2" style="width: 13px; height: 13px;"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
  lucide.createIcons();
}

function openUserModal(userId = "") {
  const modal = document.getElementById("userModal");
  const title = document.getElementById("userModalTitle");
  const form = document.getElementById("userForm");

  modal.style.display = "flex";
  form.reset();

  if (userId) {
    title.innerText = "Ubah Detail Akun Staf";
    const users = JSON.parse(localStorage.getItem("gss_users")) || [];
    const userObj = users.find(u => u.id === userId);

    if (userObj) {
      document.getElementById("userIdField").value = userObj.id;
      document.getElementById("userFormName").value = userObj.fullName;
      document.getElementById("userFormEmail").value = userObj.email;
      document.getElementById("userFormUsername").value = userObj.username;
      document.getElementById("userFormPassword").value = userObj.password;
      document.getElementById("userFormRole").value = userObj.role;
      document.getElementById("userFormDivision").value = userObj.division;
      document.getElementById("userFormPhone").value = userObj.phone;
      document.getElementById("userFormStatus").value = userObj.status;
    }
  } else {
    title.innerText = "Daftarkan Akun Karyawan Baru";
    document.getElementById("userIdField").value = "";
  }
}

function closeUserModal() {
  document.getElementById("userModal").style.display = "none";
}

function handleUserSubmit(e) {
  e.preventDefault();
  const userId = document.getElementById("userIdField").value;
  const name = document.getElementById("userFormName").value.trim();
  const email = document.getElementById("userFormEmail").value.trim();
  const username = document.getElementById("userFormUsername").value.trim();
  const password = document.getElementById("userFormPassword").value;
  const role = document.getElementById("userFormRole").value;
  const division = document.getElementById("userFormDivision").value.trim();
  const phone = document.getElementById("userFormPhone").value.trim();
  const status = document.getElementById("userFormStatus").value;

  const users = JSON.parse(localStorage.getItem("gss_users")) || [];

  if (userId) {
    // Update existing
    const idx = users.findIndex(u => u.id === userId);
    if (idx > -1) {
      users[idx] = {
        ...users[idx],
        fullName: name,
        email: email,
        username: username,
        password: password,
        role: role,
        division: division,
        phone: phone,
        status: status
      };
      showToast("Detail staf berhasil diperbarui.", "success");
    }
  } else {
    // Create new
    const emailExists = users.some(u => u.email === email || u.username === username);
    if (emailExists) {
      showToast("Email atau username sudah terdaftar!", "danger");
      return;
    }

    const newUser = {
      id: `U-${Date.now()}`,
      email: email,
      username: username,
      password: password,
      fullName: name,
      role: role,
      division: division,
      avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200", // Generic template avatar
      phone: phone,
      status: status
    };
    users.push(newUser);
    showToast("Akun baru berhasil didaftarkan.", "success");
  }

  localStorage.setItem("gss_users", JSON.stringify(users));
  closeUserModal();
  renderUsersTable();
  loadDashboardData();
}

function editUser(userId) {
  openUserModal(userId);
}

function deleteUser(userId) {
  if (confirm("Apakah Anda yakin ingin menonaktifkan/menghapus akun staf ini secara permanen?")) {
    const users = JSON.parse(localStorage.getItem("gss_users")) || [];
    const cleanUsers = users.filter(u => u.id !== userId);
    localStorage.setItem("gss_users", JSON.stringify(cleanUsers));
    
    // Also remove respective attendance logs optionally
    showToast("Akun staf berhasil dihapus.", "success");
    renderUsersTable();
    loadDashboardData();
  }
}

// ================= REKAP & EXPORT MONTHLY REPORT =================
function setupReportsFilter() {
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  const filterSelect = document.getElementById("reportUserFilter");

  if (!filterSelect) return;

  // Build filter options based on actor permissions
  if (currentUser.role === "Admin") {
    filterSelect.innerHTML = `<option value="ALL">Semua Staf Lapangan</option>` + 
      users.map(u => `<option value="${u.id}">${u.fullName} (${u.role})</option>`).join("");
  } else if (currentUser.role === "Manager") {
    const divUsers = users.filter(u => u.division === currentUser.division);
    filterSelect.innerHTML = `<option value="ALL">Semua Tim Divisi Anda</option>` + 
      divUsers.map(u => `<option value="${u.id}">${u.fullName} (${u.role})</option>`).join("");
  } else {
    // Karyawan & Intern can only select themselves
    filterSelect.innerHTML = `<option value="${currentUser.id}">${currentUser.fullName}</option>`;
    filterSelect.disabled = true;
  }

  renderReportsTable();
}

function renderReportsTable() {
  const tbody = document.getElementById("reportsTableBody");
  const selectedUser = document.getElementById("reportUserFilter").value;
  const selectedStatus = document.getElementById("reportStatusFilter").value;

  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];

  // Filtration logic
  let filteredLogs = [...logs];
  
  if (selectedUser !== "ALL") {
    filteredLogs = filteredLogs.filter(l => l.userId === selectedUser);
  } else if (currentUser.role === "Manager") {
    // If Admin/Manager filtering ALL, respect manager scope
    const teamUserIds = users.filter(u => u.division === currentUser.division).map(u => u.id);
    filteredLogs = filteredLogs.filter(l => teamUserIds.includes(l.userId));
  }

  if (selectedStatus !== "ALL") {
    filteredLogs = filteredLogs.filter(l => l.status === selectedStatus);
  }

  // Sort by date desc
  filteredLogs.sort((a,b) => b.date.localeCompare(a.date));

  if (filteredLogs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">Tidak menemukan log presensi yang cocok dengan filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = filteredLogs.map(log => {
    const user = users.find(u => u.id === log.userId) || { fullName: "Unknown", role: "Staf" };
    const workHours = log.workDuration || "0.00";
    const otHours = log.overtime || "0.00";
    const statusClass = log.status.toLowerCase();
    
    let selfieHTML = "-";
    if (log.photoIn) {
      selfieHTML = `<img src="${log.photoIn}" alt="Verifikasi" class="photo-thumb" onclick="viewPhotoLightbox('${log.photoIn}')">`;
    }

    return `
      <tr>
        <td>
          <div style="font-weight: 600;">${user.fullName}</div>
          <div style="font-size: 10px; color: var(--text-muted);">${user.role}</div>
        </td>
        <td>${formatDateString(log.date)}</td>
        <td><strong>${log.clockIn || "-"}</strong></td>
        <td><strong>${log.clockOut || "-"}</strong></td>
        <td>${workHours} Jam</td>
        <td>${otHours} Jam</td>
        <td><span class="status-badge ${statusClass}">${log.status}</span></td>
        <td>${selfieHTML}</td>
      </tr>
    `;
  }).join("");
}

// Export parsed table data to fully styled Excel format using SheetJS (XLSX)
function exportToExcel() {
  const table = document.getElementById("reportPrintArea");
  if (!table) return;

  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  
  // Format data array manually to style column cells cleanly
  const selectedUser = document.getElementById("reportUserFilter").value;
  const selectedStatus = document.getElementById("reportStatusFilter").value;

  let filtered = [...logs];
  if (selectedUser !== "ALL") {
    filtered = filtered.filter(l => l.userId === selectedUser);
  } else if (currentUser.role === "Manager") {
    const teamUserIds = users.filter(u => u.division === currentUser.division).map(u => u.id);
    filtered = filtered.filter(l => teamUserIds.includes(l.userId));
  }
  if (selectedStatus !== "ALL") {
    filtered = filtered.filter(l => l.status === selectedStatus);
  }

  // Map to neat spreadsheet rows
  const worksheetData = filtered.map(log => {
    const user = users.find(u => u.id === log.userId) || {};
    return {
      "Nama Staf": user.fullName || "Staf",
      "Role": user.role || "",
      "Divisi": user.division || "",
      "Tanggal": log.date,
      "Jam Masuk": log.clockIn || "-",
      "Jam Pulang": log.clockOut || "-",
      "Durasi Kerja (Jam)": parseFloat(log.workDuration || 0),
      "Lembur (Jam)": parseFloat(log.overtime || 0),
      "Status": log.status,
      "Foto Validasi": log.photoIn ? "Terlampir (Base64)" : "-"
    };
  });

  const ws = XLSX.utils.json_to_sheet(worksheetData);

  // Apply column layout widths dynamically
  const colWidths = [
    { wch: 22 }, // Nama Staf
    { wch: 14 }, // Role
    { wch: 22 }, // Divisi
    { wch: 12 }, // Tanggal
    { wch: 12 }, // Jam Masuk
    { wch: 12 }, // Jam Pulang
    { wch: 18 }, // Durasi Kerja
    { wch: 14 }, // Lembur
    { wch: 12 }, // Status
    { wch: 22 }  // Foto
  ];
  ws["!cols"] = colWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Rekap Laporan");

  // Output filename formulation
  const filename = `GSS_HUB_Rekap_Kehadiran_${Date.now()}.xlsx`;
  XLSX.writeFile(wb, filename);

  showToast("Excel spreadsheet berhasil diunduh!", "success");
}

// Generate print sheet PDF utilizing jsPDF document builder
function exportToPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF("l", "mm", "a4"); // Landscape layout

  const logs = JSON.parse(localStorage.getItem("gss_logs")) || [];
  const users = JSON.parse(localStorage.getItem("gss_users")) || [];
  const selectedUser = document.getElementById("reportUserFilter").value;
  const selectedStatus = document.getElementById("reportStatusFilter").value;

  let filtered = [...logs];
  if (selectedUser !== "ALL") {
    filtered = filtered.filter(l => l.userId === selectedUser);
  } else if (currentUser.role === "Manager") {
    const teamUserIds = users.filter(u => u.division === currentUser.division).map(u => u.id);
    filtered = filtered.filter(l => teamUserIds.includes(l.userId));
  }
  if (selectedStatus !== "ALL") {
    filtered = filtered.filter(l => l.status === selectedStatus);
  }

  // Draw Letter Header
  doc.setFillColor(15, 23, 42); // slate background
  doc.rect(0, 0, 297, 24, "F");

  doc.setTextColor(249, 115, 22); // orange text
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("GSS HUB", 14, 15);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("REKAPITULASI PRESENSI & PELACAKAN LAPANGAN BULANAN", 65, 15);

  // Date metadata
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`Dicetak Oleh: ${currentUser.fullName} (${currentUser.role})`, 14, 35);
  doc.text(`Waktu Cetak: ${new Date().toLocaleString("id-ID")}`, 14, 40);

  // Draw Table headers
  let y = 50;
  doc.setFillColor(243, 244, 246);
  doc.rect(14, y, 269, 8, "F");

  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text("Nama Staf", 16, y + 5);
  doc.text("Tanggal", 65, y + 5);
  doc.text("Masuk", 95, y + 5);
  doc.text("Pulang", 125, y + 5);
  doc.text("Durasi (Jam)", 155, y + 5);
  doc.text("Lembur (Jam)", 185, y + 5);
  doc.text("Status", 215, y + 5);
  doc.text("Foto Validasi", 245, y + 5);

  doc.line(14, y + 8, 283, y + 8);
  y += 8;

  // Print records
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);

  filtered.forEach(log => {
    if (y > 185) {
      doc.addPage();
      y = 20; // reset y coordinate on new page
    }

    const userObj = users.find(u => u.id === log.userId) || {};
    
    doc.text(userObj.fullName || "-", 16, y + 6);
    doc.text(log.date || "-", 65, y + 6);
    doc.text(log.clockIn || "-", 95, y + 6);
    doc.text(log.clockOut || "-", 125, y + 6);
    doc.text(`${log.workDuration || "0.00"} H`, 155, y + 6);
    doc.text(`${log.overtime || "0.00"} H`, 185, y + 6);
    doc.text(log.status || "-", 215, y + 6);
    doc.text(log.photoIn ? "Tervalidasi" : "Tanpa Foto", 245, y + 6);

    doc.line(14, y + 9, 283, y + 9);
    y += 9;
  });

  doc.save(`GSS_HUB_Laporan_Absensi_${Date.now()}.pdf`);
  showToast("Laporan PDF berhasil diunduh!", "success");
}

// ================= SETTINGS PANEL SYSTEM =================
function loadSettingsIntoForm() {
  document.getElementById("setOfficeName").value = appSettings.officeName || "";
  document.getElementById("setWorkStart").value = appSettings.workStartHour || "";
  document.getElementById("setWorkEnd").value = appSettings.workEndHour || "";
  document.getElementById("setFenceRadius").value = appSettings.radiusFence || "";
  document.getElementById("setOtBonus").value = appSettings.otBonusPerHour || "";
  document.getElementById("setOfficeLat").value = appSettings.officeLat || "";
  document.getElementById("setOfficeLng").value = appSettings.officeLng || "";
}

function saveCompanySettings(e) {
  e.preventDefault();

  appSettings.officeName = document.getElementById("setOfficeName").value;
  appSettings.workStartHour = document.getElementById("setWorkStart").value;
  appSettings.workEndHour = document.getElementById("setWorkEnd").value;
  appSettings.radiusFence = parseInt(document.getElementById("setFenceRadius").value);
  appSettings.otBonusPerHour = parseInt(document.getElementById("setOtBonus").value);
  appSettings.officeLat = parseFloat(document.getElementById("setOfficeLat").value);
  appSettings.officeLng = parseFloat(document.getElementById("setOfficeLng").value);

  localStorage.setItem("gss_settings", JSON.stringify(appSettings));
  
  // Re-initialize map frames to reflect new geolocation configuration
  if (liveMap) { liveMap.remove(); liveMap = null; }
  if (dashMap) { dashMap.remove(); dashMap = null; }

  showToast("Parameter sistem berhasil disimpan!", "success");
  addNotification("Pembaruan Sistem", "Administrator memperbarui parameter geofence dan jam operasional kantor.", "info");

  loadDashboardData();
}

// ================= NOTIFICATION CENTER & SOUNDS =================
function addNotification(title, desc, type = "info") {
  const notif = {
    id: `N-${Date.now()}`,
    title: title,
    desc: desc,
    type: type,
    time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    unread: true
  };
  notifications.unshift(notif);
  updateNotificationsBadge();
}

function updateNotificationsBadge() {
  const unreadCount = notifications.filter(n => n.unread).length;
  const badge = document.getElementById("notifCount");
  
  if (!badge) return;

  if (unreadCount > 0) {
    badge.innerText = unreadCount;
    badge.style.display = "flex";
  } else {
    badge.style.display = "none";
  }
}

function toggleNotifDropdown() {
  const dd = document.getElementById("notifDropdown");
  if (dd.style.display === "block") {
    dd.style.display = "none";
  } else {
    dd.style.display = "block";
    renderNotifsList();
  }
}

function renderNotifsList() {
  const list = document.getElementById("notifList");
  if (notifications.length === 0) {
    list.innerHTML = `<div class="notif-dropdown-empty">Tidak ada aktivitas pemberitahuan.</div>`;
    return;
  }

  list.innerHTML = notifications.map(n => {
    let icon = "info";
    if (n.type === "late") icon = "alarm-clock";
    if (n.type === "alert") icon = "alert-triangle";

    return `
      <div class="notif-item ${n.unread ? 'unread' : ''}" onclick="markNotifRead('${n.id}')">
        <div class="notif-item-icon ${n.type}">
          <i data-lucide="${icon}" style="width: 14px; height: 14px;"></i>
        </div>
        <div class="notif-item-body">
          <div class="notif-item-title">${n.title}</div>
          <div class="notif-item-desc">${n.desc}</div>
          <div class="notif-item-time">${n.time}</div>
        </div>
      </div>
    `;
  }).join("");
  lucide.createIcons();
}

function markNotifRead(id) {
  const notif = notifications.find(n => n.id === id);
  if (notif) {
    notif.unread = false;
    updateNotificationsBadge();
    renderNotifsList();
  }
}

function clearNotifications() {
  notifications = [];
  updateNotificationsBadge();
  renderNotifsList();
}

// Generate high frequency synth sound simulation when push occurs
function playNotificationSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  } catch(e) {
    console.log("Audio Context sound blocked by browser policy.", e);
  }
}

// ================= TOAST BANNER DISPLAY SYSTEM =================
function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  
  let icon = "check-circle";
  if (type === "warning") icon = "alert-circle";
  if (type === "danger") icon = "x-circle";
  if (type === "info") icon = "info";

  toast.innerHTML = `
    <i data-lucide="${icon}"></i>
    <div class="toast-body">${message}</div>
  `;

  container.appendChild(toast);
  lucide.createIcons();

  // Play micro alert sound
  if (type === "success" || type === "warning") {
    playNotificationSound();
  }

  // Remove toast after duration
  setTimeout(() => {
    toast.style.animation = "fadeIn 0.2s reverse ease-out forwards";
    setTimeout(() => toast.remove(), 200);
  }, 4000);
}

// ================= LIGHTBOX PREVIEW SYSTEM =================
function viewPhotoLightbox(photoUrl) {
  const modal = document.getElementById("lightboxModal");
  const img = document.getElementById("lightboxImg");
  img.src = photoUrl;
  modal.style.display = "flex";
}

function closeLightboxModal() {
  document.getElementById("lightboxModal").style.display = "none";
}

// ================= UTILITIES & HELPERS =================
function formatDateString(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  
  const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
  return dateObj.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}
