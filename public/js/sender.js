// Initialize Socket connection
const socket = io();

// Parse PIN from URL
const urlParams = new URLSearchParams(window.location.search);
const sessionPIN = urlParams.get('pin');

// Redirect to home if PIN is missing or invalid
if (!sessionPIN || !/^\d{6}$/.test(sessionPIN)) {
  alert('Invalid or missing Pairing PIN. Redirecting to home...');
  window.location.href = 'index.html';
}

// UI State Elements
const stateBadge = document.getElementById('state-badge');
const sosTriggerArea = document.getElementById('sos-trigger-area');
const sosMainBtn = document.getElementById('sos-main-btn');
const sosStatusHint = document.getElementById('sos-status-hint');
const emergencyDetailsPanel = document.getElementById('emergency-details-panel');
const txtTrackingMode = document.getElementById('txt-tracking-mode');
const txtCoordinates = document.getElementById('txt-coordinates');
const lblPairingPin = document.getElementById('lbl-pairing-pin');
const btnCancelSos = document.getElementById('btn-cancel-sos');

// Countdown Overlay Elements
const countdownOverlay = document.getElementById('countdown-overlay');
const countdownNumberTxt = document.getElementById('countdown-number-txt');
const countdownCirclePath = document.getElementById('countdown-circle-path');
const btnAbortCountdown = document.getElementById('btn-abort-countdown');

// Mode & Simulation Elements
const btnModeGps = document.getElementById('btn-mode-gps');
const btnModeSim = document.getElementById('btn-mode-sim');
const simControlsSection = document.getElementById('sim-controls-section');
const simButtons = document.querySelectorAll('.btn-sim');

// Application States
let isSosActive = false;
let trackingMode = 'gps'; // 'gps' or 'sim'
let gpsWatchId = null;
let simIntervalId = null;
let countdownTimer = null;
let currentRouteName = 'walk-park';
let simIndex = 0;

// Set pairing UI
lblPairingPin.textContent = sessionPIN;

// Audio context helper for synthesising beep alerts
let audioCtx = null;
function playBeep(freq, duration) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (err) {
    console.warn('Audio Synthesis not allowed by user interaction yet:', err);
  }
}

// Toast notifications utility
const toastContainer = document.getElementById('toast-container');
function showToast(message, type = 'primary') {
  const toast = document.createElement('div');
  toast.className = `toast-msg ${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 5000);
}

// 1. WebSocket Pairing Lifecycle
socket.emit('pair-sender', { pin: sessionPIN });

socket.on('pair-success', ({ pin }) => {
  console.log(`Paired with server on room: ${pin}`);
  stateBadge.className = 'badge badge-success';
  stateBadge.textContent = 'Paired & Safe';
  showToast('✅ Device Paired Successfully!', 'success');
});

socket.on('pair-error', ({ message }) => {
  alert(message);
  window.location.href = 'index.html';
});

socket.on('receiver-disconnected', () => {
  stateBadge.className = 'badge badge-warning';
  stateBadge.textContent = 'Contact Offline';
  console.warn('The responder/receiver has disconnected.');
  showToast('⚠️ Contact disconnected from session.', 'danger');
});

socket.on('sender-connected', () => {
  // If we rejoin, reset connection state
  stateBadge.className = 'badge badge-success';
  stateBadge.textContent = 'Paired & Safe';
});

// Listener for Responder Acknowledgement
socket.on('sos-acknowledged', ({ timestamp }) => {
  playBeep(880, 0.4);
  setTimeout(() => playBeep(1200, 0.3), 150);
  
  sosStatusHint.textContent = '⚠️ Responder has acknowledged your emergency! Help is on the way.';
  sosStatusHint.classList.add('alert-active');
  showToast('🚨 Responder acknowledged your SOS! Help is on the way.', 'success');
  
  if (navigator.vibrate) {
    navigator.vibrate([100, 50, 100]);
  }
});

// Listener for Responder Chat Messages
socket.on('chat-message-received', ({ senderRole, text, timestamp }) => {
  if (senderRole === 'responder') {
    showToast(`💬 Responder: ${text}`, 'primary');
    playBeep(660, 0.15);
  }
});

// 2. Geolocation & Path Simulation Setup
const SIM_ROUTES = {
  'walk-park': [
    { latitude: 40.785091, longitude: -73.968285, accuracy: 5 },
    { latitude: 40.784534, longitude: -73.967823, accuracy: 6 },
    { latitude: 40.783944, longitude: -73.967323, accuracy: 4 },
    { latitude: 40.783212, longitude: -73.966901, accuracy: 5 },
    { latitude: 40.782555, longitude: -73.966512, accuracy: 7 },
    { latitude: 40.781878, longitude: -73.966144, accuracy: 6 },
    { latitude: 40.781211, longitude: -73.965821, accuracy: 5 },
    { latitude: 40.780654, longitude: -73.965412, accuracy: 4 }
  ],
  'walk-street': [
    { latitude: 51.510067, longitude: -0.134192, accuracy: 8 },
    { latitude: 51.509744, longitude: -0.134543, accuracy: 12 },
    { latitude: 51.509355, longitude: -0.134812, accuracy: 10 },
    { latitude: 51.508922, longitude: -0.135154, accuracy: 7 },
    { latitude: 51.508511, longitude: -0.135412, accuracy: 5 },
    { latitude: 51.508088, longitude: -0.135767, accuracy: 8 }
  ],
  'stationary': [
    { latitude: 37.774929, longitude: -122.419416, accuracy: 3 },
    { latitude: 37.774929, longitude: -122.419416, accuracy: 3 },
    { latitude: 37.774929, longitude: -122.419416, accuracy: 3 }
  ]
};

// Start streaming coordinates to the responder
function startLocationBroadcast() {
  txtCoordinates.textContent = 'Locating...';
  
  if (trackingMode === 'gps') {
    txtTrackingMode.textContent = 'Actual GPS';
    if ('geolocation' in navigator) {
      const options = {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      };
      
      // Send initial coordinates
      navigator.geolocation.getCurrentPosition(
        (position) => {
          handleLocationUpdate(position.coords);
        },
        (error) => {
          console.error('Error fetching initial location:', error);
          txtCoordinates.textContent = 'GPS Error: Check permissions';
        },
        options
      );

      // Watch for position updates
      gpsWatchId = navigator.geolocation.watchPosition(
        (position) => {
          handleLocationUpdate(position.coords);
        },
        (error) => {
          console.error('Error tracking live GPS:', error);
        },
        options
      );
    } else {
      txtCoordinates.textContent = 'GPS not supported on device';
    }
  } else {
    // Simulated path mode
    txtTrackingMode.textContent = 'Simulated Walk';
    simIndex = 0;
    const routePoints = SIM_ROUTES[currentRouteName];
    
    // Broadcast first point instantly
    handleLocationUpdate(routePoints[simIndex]);
    
    // Set periodic broadcasts (every 3 seconds)
    simIntervalId = setInterval(() => {
      simIndex = (simIndex + 1) % routePoints.length;
      handleLocationUpdate(routePoints[simIndex]);
    }, 3000);
  }
}

// Stop coordinates broadcast
function stopLocationBroadcast() {
  if (gpsWatchId !== null) {
    navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = null;
  }
  if (simIntervalId !== null) {
    clearInterval(simIntervalId);
    simIntervalId = null;
  }
  txtCoordinates.textContent = 'Inactive';
}

// Relays coordinate variables to responder
function handleLocationUpdate(coords) {
  const { latitude, longitude, accuracy } = coords;
  txtCoordinates.textContent = `${latitude.toFixed(6)}, ${longitude.toFixed(6)} (±${Math.round(accuracy)}m)`;
  
  if (isSosActive) {
    socket.emit('sos-location-update', {
      pin: sessionPIN,
      location: { latitude, longitude, accuracy }
    });
  }
}

// 3. SOS Trigger Actions
function startCountdown() {
  let secondsLeft = 3;
  countdownNumberTxt.textContent = secondsLeft;
  countdownOverlay.classList.add('active');
  
  // Reset dashoffset SVG progress ring (477 is circumfrence)
  countdownCirclePath.style.strokeDashoffset = '0';
  playBeep(440, 0.1);

  countdownTimer = setInterval(() => {
    secondsLeft--;
    countdownNumberTxt.textContent = secondsLeft;
    
    // Update circle SVG path dashoffset based on remaining time
    const progress = (3 - secondsLeft) / 3;
    countdownCirclePath.style.strokeDashoffset = (477 * progress).toString();

    if (secondsLeft > 0) {
      playBeep(440, 0.1);
    } else {
      // Countdown finished - activate SOS!
      clearInterval(countdownTimer);
      countdownOverlay.classList.remove('active');
      triggerSOS();
    }
  }, 1000);
}

function abortCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  countdownOverlay.classList.remove('active');
  playBeep(220, 0.25);
  console.log('SOS countdown aborted by user.');
}

function triggerSOS() {
  isSosActive = true;
  sosTriggerArea.classList.add('active');
  stateBadge.className = 'badge badge-danger';
  stateBadge.textContent = 'Emergency Active';
  sosStatusHint.textContent = '🔴 SOS Active! Location is being shared live.';
  sosStatusHint.classList.add('alert-active');
  
  emergencyDetailsPanel.style.display = 'flex';
  btnCancelSos.style.display = 'block';

  // High pitch sirens to signal activation
  playBeep(987.77, 0.35);
  setTimeout(() => playBeep(1318.51, 0.4), 200);

  // Vibrate mobile device
  if (navigator.vibrate) {
    navigator.vibrate([500, 200, 500, 200, 500]);
  }

  // Get initial position first to pack into trigger
  let initialLocation = null;
  if (trackingMode === 'sim') {
    initialLocation = SIM_ROUTES[currentRouteName][0];
  }

  // Emit activation event
  socket.emit('sos-trigger', {
    pin: sessionPIN,
    message: 'Help me! I am in trouble and need assistance immediately.',
    location: initialLocation
  });

  // Start continuous location sharing
  startLocationBroadcast();
}

function cancelSOS() {
  isSosActive = false;
  sosTriggerArea.classList.remove('active');
  stateBadge.className = 'badge badge-success';
  stateBadge.textContent = 'Paired & Safe';
  sosStatusHint.textContent = 'Tap the button in case of trouble. It will notify your responder and start sharing your live location.';
  sosStatusHint.classList.remove('alert-active');
  
  emergencyDetailsPanel.style.display = 'none';
  btnCancelSos.style.display = 'none';

  // Emit cancel event
  socket.emit('sos-cancel', { pin: sessionPIN });
  
  // Stop broadcasts
  stopLocationBroadcast();

  // Play safe beep
  playBeep(523.25, 0.3);
}

// 4. Interactive Event Binding
sosMainBtn.addEventListener('click', () => {
  if (!isSosActive) {
    startCountdown();
  }
});

btnAbortCountdown.addEventListener('click', abortCountdown);
btnCancelSos.addEventListener('click', cancelSOS);

// Switch Modes (GPS vs Simulation)
btnModeGps.addEventListener('click', () => {
  if (trackingMode === 'gps') return;
  trackingMode = 'gps';
  btnModeGps.className = 'btn btn-primary';
  btnModeSim.className = 'btn btn-secondary';
  simControlsSection.style.display = 'none';
  
  if (isSosActive) {
    stopLocationBroadcast();
    startLocationBroadcast();
  }
});

btnModeSim.addEventListener('click', () => {
  if (trackingMode === 'sim') return;
  trackingMode = 'sim';
  btnModeSim.className = 'btn btn-primary';
  btnModeGps.className = 'btn btn-secondary';
  simControlsSection.style.display = 'block';
  
  if (isSosActive) {
    stopLocationBroadcast();
    startLocationBroadcast();
  }
});

// Route selection logic
simButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    simButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentRouteName = btn.dataset.route;
    
    if (isSosActive && trackingMode === 'sim') {
      stopLocationBroadcast();
      startLocationBroadcast();
    }
  });
});
