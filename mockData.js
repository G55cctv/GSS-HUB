// mockData.js - Initial database seeds for GSS HUB
// Saved in localStorage to enable stateful edits, updates, and persistence across page reloads.

const INITIAL_USERS = [
  {
    id: "U001",
    email: "admin@gss.com",
    username: "admin",
    password: "123",
    fullName: "Ahmad Dahlan",
    role: "Admin",
    division: "Operations",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200",
    phone: "0812-3456-7890",
    status: "Active"
  },
  {
    id: "U002",
    email: "manager@gss.com",
    username: "manager",
    password: "123",
    fullName: "Budi Santoso",
    role: "Manager",
    division: "Field Staf & Engineering",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200",
    phone: "0813-9876-5432",
    status: "Active"
  },
  {
    id: "U003",
    email: "karyawan@gss.com",
    username: "karyawan",
    password: "123",
    fullName: "Chandra Wijaya",
    role: "Karyawan",
    division: "Field Staf & Engineering",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200",
    phone: "0815-5555-4444",
    status: "Active",
    bonusTargetDays: 20, // Total days needed for target
    currentBonusDays: 16 // Progress so far
  },
  {
    id: "U004",
    email: "magang@gss.com",
    username: "magang",
    password: "123",
    fullName: "Dina Larasati",
    role: "Magang/PKL",
    division: "Field Staf & Engineering",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200",
    phone: "0816-7777-8888",
    status: "Active"
  },
  {
    id: "U005",
    email: "eko@gss.com",
    username: "eko",
    password: "123",
    fullName: "Eko Prasetyo",
    role: "Karyawan",
    division: "Operations",
    avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=200",
    phone: "0817-1111-2222",
    status: "Active",
    bonusTargetDays: 20,
    currentBonusDays: 12
  }
];

// Generator for mock attendance logs for June & July 2026
function generateMockLogs() {
  const logs = [];
  const usersToLog = [
    { id: "U003", name: "Chandra Wijaya", role: "Karyawan" },
    { id: "U004", name: "Dina Larasati", role: "Magang/PKL" },
    { id: "U005", name: "Eko Prasetyo", role: "Karyawan" }
  ];

  const currentDate = new Date();
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // Current month

  // Seed 15 days of records for the current month
  for (let day = 1; day <= 15; day++) {
    // Skip weekends
    const dateObj = new Date(year, month, day);
    const dayOfWeek = dateObj.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue;

    const dateStr = dateObj.toLocaleDateString("id-ID", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).split("/").reverse().join("-"); // YYYY-MM-DD standard format

    usersToLog.forEach(user => {
      // Add slight randomness in clock-in
      const isLate = Math.random() > 0.75;
      const isAbsent = Math.random() > 0.93;
      const isSick = !isAbsent && Math.random() > 0.95;
      const isPermit = !isAbsent && !isSick && Math.random() > 0.96;

      if (isAbsent) {
        logs.push({
          id: `L-${user.id}-${day}`,
          userId: user.id,
          date: dateStr,
          status: "Alpa",
          clockIn: null,
          clockOut: null,
          workDuration: null,
          overtime: null,
          photoIn: null,
          photoOut: null
        });
        return;
      }

      if (isSick || isPermit) {
        logs.push({
          id: `L-${user.id}-${day}`,
          userId: user.id,
          date: dateStr,
          status: isSick ? "Sakit" : "Izin",
          clockIn: null,
          clockOut: null,
          workDuration: null,
          overtime: null,
          notes: isSick ? "Surat sakit dokter terlampir" : "Acara keluarga penting",
          photoIn: null,
          photoOut: null
        });
        return;
      }

      const clockInHour = isLate ? 8 : 7;
      const clockInMin = isLate ? Math.floor(Math.random() * 20) + 5 : Math.floor(Math.random() * 45) + 10;
      const clockInStr = `${String(clockInHour).padStart(2, "0")}:${String(clockInMin).padStart(2, "0")}:12`;

      // Clock-out
      const hasOvertime = user.role === "Karyawan" && Math.random() > 0.5;
      const clockOutHour = hasOvertime ? 19 : 17;
      const clockOutMin = Math.floor(Math.random() * 15);
      const clockOutStr = `${String(clockOutHour).padStart(2, "0")}:${String(clockOutMin).padStart(2, "0")}:45`;

      // Durations
      const durationHours = clockOutHour - clockInHour + (clockOutMin - clockInMin) / 60;
      const overtimeHours = hasOvertime ? (clockOutHour - 17 + clockOutMin / 60) : 0;

      // Mock base64 watermarked photo for historical display
      const canvas = document.createElement("canvas");
      canvas.width = 150;
      canvas.height = 150;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 0, 150, 150);
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(75, 60, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(75, 130, 50, Math.PI, 0);
      ctx.fill();
      // watermark texts
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.font = "8px Outfit";
      ctx.fillText(`${dateStr} ${clockInStr}`, 5, 140);
      ctx.fillText("GPS: -6.1754, 106.8272", 5, 148);
      const mockPhoto = canvas.toDataURL();

      logs.push({
        id: `L-${user.id}-${day}`,
        userId: user.id,
        date: dateStr,
        status: isLate ? "Lambat" : "Hadir",
        clockIn: clockInStr,
        clockOut: clockOutStr,
        workDuration: durationHours.toFixed(2),
        overtime: overtimeHours > 0 ? overtimeHours.toFixed(2) : null,
        photoIn: mockPhoto,
        photoOut: mockPhoto,
        gpsIn: { lat: -6.175392 + (Math.random() - 0.5) * 0.002, lng: 106.827153 + (Math.random() - 0.5) * 0.002 },
        gpsOut: { lat: -6.175392 + (Math.random() - 0.5) * 0.002, lng: 106.827153 + (Math.random() - 0.5) * 0.002 }
      });
    });
  }
  return logs;
}

// Office central configuration
const DEFAULT_SETTINGS = {
  officeName: "GSS HUB HQ",
  officeLat: -6.175392, // Monas, Jakarta as center point
  officeLng: 106.827153,
  radiusFence: 250, // in meters
  workStartHour: "08:00",
  workEndHour: "17:00",
  otBonusPerHour: 35000, // Rp 35,000 / hour
  attendanceBonusThreshold: 20 // 20 days perfect attendance
};

// Real-time tracking mock paths around Jakarta for active users
// Admin/Manager will see active markers animatedly traversing these paths during work hours
const LIVE_TRACKING_ROUTES = {
  "U003": [ // Chandra Wijaya route
    { lat: -6.175392, lng: 106.827153, place: "Office HQ" },
    { lat: -6.178920, lng: 106.829340, place: "Gambir Station Area" },
    { lat: -6.182400, lng: 106.831500, place: "Tani Monument" },
    { lat: -6.186500, lng: 106.824000, place: "Thamrin Office Site" },
    { lat: -6.191200, lng: 106.822900, place: "Bundaran HI Hub" },
    { lat: -6.183400, lng: 106.819000, place: "Tanah Abang Site" },
    { lat: -6.175392, lng: 106.827153, place: "Office HQ" }
  ],
  "U004": [ // Dina Larasati route
    { lat: -6.175392, lng: 106.827153, place: "Office HQ" },
    { lat: -6.172100, lng: 106.820200, place: "Harmoni Junction" },
    { lat: -6.166400, lng: 106.821500, place: "Gajah Mada Plaza" },
    { lat: -6.159200, lng: 106.819500, place: "Mangga Besar Outpost" },
    { lat: -6.175392, lng: 106.827153, place: "Office HQ" }
  ],
  "U005": [ // Eko Prasetyo route
    { lat: -6.175392, lng: 106.827153, place: "Office HQ" },
    { lat: -6.180500, lng: 106.838900, place: "Kwitang Warehouse" },
    { lat: -6.184300, lng: 106.845200, place: "Senen Hub" },
    { lat: -6.198900, lng: 106.843100, place: "Salemba Depot" },
    { lat: -6.175392, lng: 106.827153, place: "Office HQ" }
  ]
};

// Initializing DB and saving to localStorage if not exists
function initDatabase() {
  if (!localStorage.getItem("gss_users")) {
    localStorage.setItem("gss_users", JSON.stringify(INITIAL_USERS));
  }
  if (!localStorage.getItem("gss_logs")) {
    // Generate dummy logs if browser environment (or mock placeholder if running in server test)
    try {
      const logs = generateMockLogs();
      localStorage.setItem("gss_logs", JSON.stringify(logs));
    } catch(e) {
      console.warn("Failed to pre-generate canvas logs; using empty array fallback.", e);
      localStorage.setItem("gss_logs", JSON.stringify([]));
    }
  }
  if (!localStorage.getItem("gss_settings")) {
    localStorage.setItem("gss_settings", JSON.stringify(DEFAULT_SETTINGS));
  }
}

// Invoke database initialization on loading mockData.js
initDatabase();
