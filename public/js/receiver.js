// Connect to Socket.io
const socket = io();

// UI Elements
const lblSocketStatus = document.getElementById('lbl-socket-status');
const lblDisplayPin = document.getElementById('lbl-display-pin');
const badgeTrackingState = document.getElementById('badge-tracking-state');
const lblSenderConnection = document.getElementById('lbl-sender-connection');
const lblLastUpdate = document.getElementById('lbl-last-update');
const lblAccuracyIndex = document.getElementById('lbl-accuracy-index');

const btnActionCall = document.getElementById('btn-action-call');
const btnActionDirections = document.getElementById('btn-action-directions');

const bannerSos = document.getElementById('banner-sos');
const btnBannerAck = document.getElementById('btn-banner-ack');

const chatMessagesBox = document.getElementById('chat-messages-box');
const chatForm = document.getElementById('chat-form');
const chatInputTxt = document.getElementById('chat-input-txt');
const chatSendBtn = document.getElementById('chat-send-btn');

// State Variables
let sessionPIN = null;
let isSosAlertActive = false;
let senderCoordsHistory = [];
let isSenderConnected = false;

// Leaflet Map Variables
let map = null;
let senderMarker = null;
let accuracyCircle = null;
let routePolyline = null;

// Siren Audio Synthesizer variables
let audioCtx = null;
let sirenOsc1 = null;
let sirenOsc2 = null;
let sirenGain = null;
let sirenIntervalId = null;

// 1. Initialize Map (Leaflet)
function initMap() {
  // Center map on a default coordinate (New York) with low zoom level
  map = L.map('map', {
    zoomControl: true,
    attributionControl: false
  }).setView([40.785091, -73.968285], 13);

  // Use CartoDB Dark Matter tiles for a premium dark styling
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 20
  }).addTo(map);
  
  // Custom Zoom Control positioning
  L.control.zoom({
    position: 'bottomright'
  }).addTo(map);
}

// Custom Marker Creator (HTML overlay with pulsing radar effect)
const customSosIcon = L.divIcon({
  className: 'sos-marker-icon',
  html: '<div class="marker-pulse"></div><div class="marker-pin"></div>',
  iconSize: [40, 40],
  iconAnchor: [20, 20]
});

// Update or initialize tracking markers
function updateMapLocation(lat, lng, accuracy) {
  if (!map) return;

  const latlng = [lat, lng];

  if (!senderMarker) {
    // Initialize Marker
    senderMarker = L.marker(latlng, { icon: customSosIcon }).addTo(map);
    // Initialize Accuracy Circle
    accuracyCircle = L.circle(latlng, {
      radius: accuracy || 10,
      color: '#ef4444',
      fillColor: '#ef4444',
      fillOpacity: 0.15,
      weight: 1.5
    }).addTo(map);
    // Initialize Polyline Path
    routePolyline = L.polyline([latlng], {
      color: '#818cf8',
      weight: 3,
      opacity: 0.8
    }).addTo(map);
  } else {
    // Update Marker and Circle
    senderMarker.setLatLng(latlng);
    accuracyCircle.setLatLng(latlng);
    accuracyCircle.setRadius(accuracy || 10);
    // Append coordinates to polyline
    routePolyline.addLatLng(latlng);
  }

  senderCoordsHistory.push(latlng);
  
  // Smoothly center the map view
  map.setView(latlng, map.getZoom() > 14 ? map.getZoom() : 16, { animate: true });
}

// 2. Audio Siren Synthesizer
function startSiren() {
  try {
    if (sirenIntervalId) return; // already playing
    
    // Create AudioContext on-demand (bypasses browser autoplay restrictions during user click)
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    sirenGain = audioCtx.createGain();
    sirenGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
    sirenGain.connect(audioCtx.destination);

    // Tone oscillators
    sirenOsc1 = audioCtx.createOscillator();
    sirenOsc1.type = 'sawtooth';
    sirenOsc1.frequency.setValueAtTime(600, audioCtx.currentTime);
    sirenOsc1.connect(sirenGain);
    sirenOsc1.start();

    // Volume ramp up
    sirenGain.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 0.1);

    // Continuous alert pitch oscillation (Classic wailing siren)
    let highPitch = false;
    sirenIntervalId = setInterval(() => {
      if (!audioCtx) return;
      const targetFreq = highPitch ? 550 : 850;
      sirenOsc1.frequency.exponentialRampToValueAtTime(targetFreq, audioCtx.currentTime + 0.4);
      highPitch = !highPitch;
    }, 450);
  } catch (err) {
    console.warn('Audio synthesis warning:', err);
  }
}

function stopSiren() {
  if (sirenIntervalId) {
    clearInterval(sirenIntervalId);
    sirenIntervalId = null;
  }
  
  if (sirenGain && audioCtx) {
    try {
      sirenGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
      setTimeout(() => {
        if (sirenOsc1) { sirenOsc1.stop(); sirenOsc1 = null; }
        if (audioCtx) { audioCtx.close(); audioCtx = null; }
      }, 300);
    } catch (e) {
      console.warn(e);
    }
  }
}

// 3. Chat and Log Utilities
function appendMessage(text, role, timestamp = new Date().toISOString()) {
  const timeStr = new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const bubble = document.createElement('div');

  if (role === 'system') {
    bubble.className = 'msg-bubble msg-system';
    bubble.textContent = text;
  } else if (role === 'system-danger') {
    bubble.className = 'msg-bubble msg-system danger';
    bubble.textContent = `🚨 ${text}`;
  } else if (role === 'system-success') {
    bubble.className = 'msg-bubble msg-system success';
    bubble.textContent = `✅ ${text}`;
  } else {
    bubble.className = `msg-bubble msg-${role}`;
    bubble.innerHTML = `
      <div>${escapeHTML(text)}</div>
      <span class="msg-time">${timeStr}</span>
    `;
  }

  chatMessagesBox.appendChild(bubble);
  // Auto scroll to bottom
  chatMessagesBox.scrollTop = chatMessagesBox.scrollHeight;
}

function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

// Request Notification Permission
if ('Notification' in window) {
  Notification.requestPermission();
}

function triggerDesktopNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, {
      body,
      icon: 'https://img.icons8.com/color/96/emergency-beacon.png'
    });
  }
}

// 4. WebSocket Event Handlers
socket.on('connect', () => {
  lblSocketStatus.className = 'badge badge-success';
  lblSocketStatus.textContent = 'Server Connected';
  
  // Register receiver to get PIN
  socket.emit('register-receiver');
});

socket.on('disconnect', () => {
  lblSocketStatus.className = 'badge badge-danger';
  lblSocketStatus.textContent = 'Disconnected';
});

socket.on('receiver-registered', ({ pin }) => {
  sessionPIN = pin;
  lblDisplayPin.textContent = pin;
  appendMessage(`Session created. Pairing PIN is: ${pin}`, 'system');
});

socket.on('sender-connected', () => {
  isSenderConnected = true;
  lblSenderConnection.textContent = 'Yes';
  lblSenderConnection.style.color = '#34d399';
  
  // Enable form fields
  chatInputTxt.removeAttribute('disabled');
  chatSendBtn.removeAttribute('disabled');
  
  badgeTrackingState.className = 'badge badge-success';
  badgeTrackingState.textContent = 'Safe / Paired';
  
  appendMessage('Sender paired successfully and is safe.', 'system-success');
});

socket.on('receiver-disconnected', () => {
  appendMessage('Responder dashboard warning: you are paired elsewhere.', 'system');
});

// Listener for SOS Alerts
socket.on('sos-alert', ({ timestamp, message, location }) => {
  isSosAlertActive = true;
  badgeTrackingState.className = 'badge badge-danger';
  badgeTrackingState.textContent = 'Emergency Active';
  
  // Show red sliding alert banner
  bannerSos.classList.add('active');
  
  // Trigger Siren alert noise
  startSiren();

  // Desktop alert notifications
  triggerDesktopNotification('⚠️ EMERGENCY BEACON DETECTED!', message);

  // Log message
  appendMessage(`SOS triggered: "${message}"`, 'system-danger', timestamp);

  // Enable Quick action calls
  btnActionCall.removeAttribute('disabled');
  
  // Process location if sent in initial load
  if (location) {
    const { latitude, longitude, accuracy } = location;
    lblLastUpdate.textContent = new Date(timestamp).toLocaleTimeString();
    lblAccuracyIndex.textContent = `±${Math.round(accuracy)}m`;
    
    updateMapLocation(latitude, longitude, accuracy);
    btnActionDirections.removeAttribute('disabled');
  }
});

// Listener for real-time location stream relays
socket.on('location-update-received', ({ timestamp, location }) => {
  const { latitude, longitude, accuracy } = location;
  
  lblLastUpdate.textContent = new Date(timestamp).toLocaleTimeString();
  lblAccuracyIndex.textContent = `±${Math.round(accuracy)}m`;

  updateMapLocation(latitude, longitude, accuracy);
  
  // Enable Directions button
  btnActionDirections.removeAttribute('disabled');
  
  appendMessage(`Location tracking ping: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`, 'system', timestamp);
});

// Listener for SOS Cancellation
socket.on('sos-cancelled', ({ timestamp }) => {
  isSosAlertActive = false;
  bannerSos.classList.remove('active');
  
  // Stop sirens
  stopSiren();

  badgeTrackingState.className = 'badge badge-success';
  badgeTrackingState.textContent = 'Safe / Paired';

  appendMessage('Sender marked themselves as SAFE. Alert has ended.', 'system-success', timestamp);
  
  // Grey out tracking path to signify historic trail
  if (routePolyline) {
    routePolyline.setStyle({ color: '#64748b', opacity: 0.5 });
  }
});

// Listener for chat communications
socket.on('chat-message-received', ({ senderRole, text, timestamp }) => {
  appendMessage(text, senderRole, timestamp);
});

// 5. User Input Form Hooks
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInputTxt.value.trim();
  if (text) {
    socket.emit('chat-message', {
      pin: sessionPIN,
      text,
      senderRole: 'responder'
    });
    chatInputTxt.value = '';
    chatInputTxt.focus();
  }
});

// Acknowledge SOS
btnBannerAck.addEventListener('click', () => {
  if (sessionPIN) {
    socket.emit('sos-acknowledge', { pin: sessionPIN });
    
    // Stop local alarms
    stopSiren();
    bannerSos.classList.remove('active');
    
    appendMessage('You acknowledged the emergency trigger.', 'system');
  }
});

// Emergency Phone Calling Actions (Opens default system dialer)
btnActionCall.addEventListener('click', () => {
  if (isSosAlertActive) {
    window.open('tel:911', '_self'); // Change to local emergency line as needed
  }
});

// Google Directions redirection
btnActionDirections.addEventListener('click', () => {
  if (senderCoordsHistory.length > 0) {
    const lastCoords = senderCoordsHistory[senderCoordsHistory.length - 1];
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lastCoords[0]},${lastCoords[1]}`;
    window.open(url, '_blank');
  }
});

// Page Initialization
window.addEventListener('load', () => {
  initMap();
});
