const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"],
  },
});

const players = {};

io.on("connection", (socket) => {
  console.log(`New player connected  [id: ${socket.id}]`);

  // Initialize player state
  players[socket.id] = {
    x: 0,
    y: 0.3,
    z: 0,
    hullRotationY: 0,
    turretRotationY: 0,
    hp: 100,
    isDead: false,
    score: 0,
  };

  // Send current state to the new player
  socket.emit("init", { id: socket.id, players });

  // Tell others about the new player
  socket.broadcast.emit("player_joined", { id: socket.id, state: players[socket.id] });

  socket.on("update_state", (state) => {
    if (players[socket.id] && !players[socket.id].isDead) {
      // Retain secure state properties
      const currentHp = players[socket.id].hp;
      const currentScore = players[socket.id].score;
      players[socket.id] = state;
      players[socket.id].hp = currentHp;
      players[socket.id].score = currentScore;
      players[socket.id].isDead = false; // preserve
    }
  });

  socket.on("shoot", (data) => {
    if (!players[socket.id] || players[socket.id].isDead) return;

    // Broadcast visual effect to all others
    socket.broadcast.emit("player_shot", { id: socket.id, ...data });

    // Track physically on server
    projectiles.push({
      ownerId: socket.id,
      x: data.x,
      y: data.y,
      z: data.z,
      vx: data.vx,
      vy: data.vy,
      vz: data.vz,
      life: 40 // 2 seconds at 20fps
    });
  });

  socket.on("disconnect", () => {
    console.log(`Player disconnected  [id: ${socket.id}]`);
    delete players[socket.id];
    io.emit("player_disconnected", socket.id);
  });
});

let projectiles = [];

// Broadcast game state 20 times per second
setInterval(() => {
  // Update projectiles and check collisions
  for (let i = projectiles.length - 1; i >= 0; i--) {
    let p = projectiles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.z += p.vz;
    p.life--;

    let hit = false;
    for (let id in players) {
      if (id !== p.ownerId) {
        let e = players[id];
        if (e.isDead || e.hp <= 0) continue;
        
        let dx = e.x - p.x;
        let dz = e.z - p.z;
        let dist = Math.sqrt(dx * dx + dz * dz);
        
        if (dist < 1.5) { // tank radius
          e.hp -= 20;
          if (e.hp <= 0) {
            e.hp = 0;
            e.isDead = true;
            
            // Score handling
            if (players[p.ownerId]) {
              players[p.ownerId].score += 1;
              io.emit("score_update", { id: p.ownerId, score: players[p.ownerId].score });
            }

            io.emit("player_died", { id: id, x: e.x, y: e.y, z: e.z });

            // Respawn after 3 seconds
            setTimeout(() => {
              console.log('Respawn triggered for:', id);
              if (players[id]) {
                const rx = (Math.random() * 40) - 20;
                const rz = (Math.random() * 40) - 20;
                players[id].hp = 100;
                players[id].isDead = false;
                players[id].x = rx;
                players[id].z = rz;
                io.to(id).emit("player_respawn", { hp: 100, x: rx, z: rz });
              }
            }, 3000);
          }
          hit = true;
          break;
        }
      }
    }

    if (hit || p.life <= 0) {
      projectiles.splice(i, 1);
    }
  }

  io.emit("state_update", players);
}, 50);

const PORT = 4000;
server.listen(PORT, () => {
  console.log(`🚀 Tank Legends server running on http://localhost:${PORT}`);
});
