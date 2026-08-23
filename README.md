# 🚨 BeaconSOS — Real-Time Emergency Location Tracker

**BeaconSOS** is a full-stack, real-time emergency safety application that lets a person in danger instantly share their live GPS location with a trusted emergency responder — all with a single tap.

Built with **Node.js**, **Socket.IO**, and **Leaflet.js**, it works as a Progressive Web App (PWA) and runs entirely in the browser with no native app installation required.

---

## ✨ Features

- **One-Tap SOS Activation** — 3-second countdown with abort option to prevent accidental triggers
- **Live GPS Tracking** — Streams real-time coordinates from the sender to the responder's interactive map
- **PIN-Based Pairing** — Secure 6-digit session PIN pairs the sender and responder without accounts or sign-ups
- **Interactive Leaflet Map** — Dark-themed map with a pulsing SOS marker and historical route polyline
- **Bidirectional Chat** — Real-time messaging between sender and responder during an active session
- **SOS Acknowledgement** — Responder can acknowledge the alert, notifying the sender that help is coming
- **Audio Alerts** — Synthesized siren on the responder's dashboard and confirmation beeps on the sender's device
- **Desktop Notifications** — Browser push notifications alert the responder even when the tab is in the background
- **Emergency Quick Actions** — One-click 911 call and Google Maps directions to the sender's last known location
- **Simulation Mode** — Test the full flow with pre-built GPS route simulations (no real GPS needed)
- **PWA Support** — Installable as a home screen app on Android and iOS via the Web App Manifest

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express.js |
| Real-Time Comms | Socket.IO (WebSockets) |
| Frontend | Vanilla HTML5, CSS3, JavaScript (ES6+) |
| Maps | Leaflet.js with CartoDB Dark Matter tiles |
| Audio | Web Audio API |
| PWA | Service Worker + Web App Manifest |
| Geolocation | Browser Geolocation API |

---

## 📁 Project Structure

```
beacon-sos/
├── server.js               # Express + Socket.IO server
├── package.json
├── public/
│   ├── index.html          # Landing page (role selection)
│   ├── sender.html         # Sender (person in danger) UI
│   ├── receiver.html       # Responder (emergency contact) dashboard
│   ├── manifest.json       # PWA manifest
│   ├── sw.js               # Service Worker for offline caching
│   ├── css/
│   │   ├── style.css       # Shared global styles & design system
│   │   ├── sender.css      # Sender page styles
│   │   └── receiver.css    # Responder dashboard styles
│   └── js/
│       ├── sender.js       # Sender logic (SOS, GPS, socket events)
│       └── receiver.js     # Responder logic (map, siren, chat)
```

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v16 or higher
- npm

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/Bishh-ui/Location_tracer.git
cd Location_tracer

# 2. Install dependencies
npm install

# 3. Start the server
npm start
```

The server starts at **http://localhost:3000**

---

## 🔄 How It Works

```
Responder opens receiver.html
  └─> Server generates a 6-digit PIN
  └─> Responder shares PIN with the sender

Sender opens index.html, enters PIN
  └─> Paired into a private Socket.IO room

Sender taps SOS button
  └─> 3-second countdown starts
  └─> On confirm: SOS event fires to the room
  └─> Responder sees alert banner + siren + desktop notification

GPS coordinates stream every few seconds
  └─> Responder's map updates in real time with pulsing marker + route trail

Responder clicks "Acknowledge"
  └─> Sender receives confirmation that help is coming

Sender taps "I Am Safe" to cancel
  └─> All alerts stop, route trail greys out on the map
```

---

## 🌐 Deployment

This app can be deployed to any Node.js-compatible hosting platform:

- **Railway** — `railway up`
- **Render** — connect your GitHub repo and set start command to `node server.js`
- **Heroku** — `git push heroku main`

> For production, make sure the hosting platform supports **WebSockets** (Socket.IO requires persistent connections).

---

## 📱 PWA Installation

1. Open the app in Chrome on Android or Safari on iOS
2. Tap **"Add to Home Screen"** from the browser menu
3. The app installs with a standalone full-screen experience

---

## ⚠️ Notes

- GPS accuracy depends on the device hardware and environment (indoors may have reduced accuracy)
- The simulation mode is for testing and demo purposes only
- For production use, replace the `tel:911` call with the appropriate local emergency number

---

## 📄 License

MIT License — free to use, modify, and distribute.

---

> Built with ❤️ for personal safety. Every second counts.
