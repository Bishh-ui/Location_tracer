const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Store active pairing sessions: PIN -> socketId of receiver
const activeSessions = new Map();

// Helper to generate a random 6-digit PIN
function generatePIN() {
  let pin;
  do {
    pin = Math.floor(100000 + Math.random() * 900000).toString();
  } while (activeSessions.has(pin));
  return pin;
}

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // 1. Receiver requests a new session PIN
  socket.on('register-receiver', () => {
    const pin = generatePIN();
    activeSessions.set(pin, socket.id);
    socket.join(pin); // Join room named by PIN
    socket.emit('receiver-registered', { pin });
    console.log(`Receiver registered with PIN: ${pin}`);
  });

  // 2. Sender attempts to pair with a PIN
  socket.on('pair-sender', ({ pin }) => {
    if (activeSessions.has(pin)) {
      socket.join(pin); // Join the same room
      socket.emit('pair-success', { pin });
      
      // Notify the receiver in the room that sender has joined
      socket.to(pin).emit('sender-connected');
      console.log(`Sender paired successfully with PIN: ${pin}`);
    } else {
      socket.emit('pair-error', { message: 'Invalid PIN. Please check and try again.' });
    }
  });

  // 3. Sender triggers SOS
  socket.on('sos-trigger', ({ pin, message, location }) => {
    console.log(`SOS Triggered in room ${pin} with location:`, location);
    // Broadcast SOS alert to everyone in the room except the sender
    socket.to(pin).emit('sos-alert', {
      timestamp: new Date().toISOString(),
      message: message || 'I need help!',
      location
    });
  });

  // 4. Sender sends live location updates
  socket.on('sos-location-update', ({ pin, location }) => {
    console.log(`Location update for room ${pin}:`, location);
    socket.to(pin).emit('location-update-received', {
      timestamp: new Date().toISOString(),
      location
    });
  });

  // 5. Sender cancels SOS
  socket.on('sos-cancel', ({ pin }) => {
    console.log(`SOS cancelled in room ${pin}`);
    socket.to(pin).emit('sos-cancelled', {
      timestamp: new Date().toISOString()
    });
  });

  // 6. Receiver acknowledges SOS
  socket.on('sos-acknowledge', ({ pin }) => {
    console.log(`SOS acknowledged in room ${pin}`);
    socket.to(pin).emit('sos-acknowledged', {
      timestamp: new Date().toISOString()
    });
  });

  // 7. Receiver sends a chat-like message
  socket.on('chat-message', ({ pin, text, senderRole }) => {
    console.log(`Chat in room ${pin} from ${senderRole}: ${text}`);
    // Broadcast to everyone in the room
    io.to(pin).emit('chat-message-received', {
      senderRole,
      text,
      timestamp: new Date().toISOString()
    });
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    
    // Find if this was a receiver's socket and clean up PIN
    for (const [pin, receiverSocketId] of activeSessions.entries()) {
      if (receiverSocketId === socket.id) {
        io.to(pin).emit('receiver-disconnected');
        activeSessions.delete(pin);
        console.log(`Receiver disconnected. Cleaned up PIN: ${pin}`);
        break;
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
