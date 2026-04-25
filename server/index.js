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

io.on("connection", (socket) => {
  console.log(`New player connected  [id: ${socket.id}]`);

  socket.on("hello", (msg) => {
    console.log(`Hello from client: ${msg}`);
  });

  socket.on("disconnect", () => {
    console.log(`Player disconnected  [id: ${socket.id}]`);
  });
});

const PORT = 4000;
server.listen(PORT, () => {
  console.log(`🚀 Tank Legends server running on http://localhost:${PORT}`);
});
