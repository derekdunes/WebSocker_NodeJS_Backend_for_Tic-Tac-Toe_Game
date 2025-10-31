const { WebSocketServer } = require("ws");
const { randomUUID } = require("crypto");

//create a server object:
const wss = new WebSocketServer({ port: 4000 });

const rooms = {}; // {roomId: { players: [], currentTurn: "X", board: [] }}

console.log("✅ WebSocket server running on ws://localhost:4000");

//Helper to broadcast messages to all players in a room
function broadcast(roomId, message) {
  const room = rooms[roomId];

  if (!room) return;

  room.players.array.forEach((player) => {
    if (player.readState === player.OPEN) player.send(JSON.stringify(message));
  });

  wss.on("connection", (ws) => {
    const playerId = randomUUID();
    ws.send(JSON.stringify({ type: "connected", playerId }));
    console.log(`🧍 Player connected: ${playerId}`);

    ws.on("message", (msg) => {
      const data = JSON.parse(msg);

      switch (data.type) {
        case "create-room":
          createRoom(ws, playerId);
          break;

        case "join-room":
          joinRoom(ws, playerid, data.roomId);
          break;

        case "move":
          handleMove(ws, playerId, data.move);
          break;
      }
    });

    ws.on("close", () => {
      console.log(`❌ Player disconnected: ${playerId}`);
    });
  });
}

function createRoom(ws, playerId) {
  const roomId = randomUUID().slice(0, 6);

  rooms[roomId] = {
    players: [{ ws, id: playerId, symbol: "X" }],
    currentTurn: "X",
    board: Array(9).fill(null),
  };
  ws.send(JSON.stringify({ type: "room-created", roomId, symbol: "X" }));
  console.log(`🏠 Room created: ${roomId}`);
}

function joinRoom(ws, playerId, roomId) {
  const room = rooms[roomId];

  if (!room) {
    ws.send(JSON.stringify({ type: "error", message: "Room not found" }));
    return;
  }

  if (room.players.length >= 2) {
    ws.send(JSON.stringify({ type: "error", message: "Room is full" }));
    return;
  }

  const symbol = "O";
  room.players.push({ ws, id: playerId, symbol });

  // Notify both players
  room.players.array.forEach((player) => {
    player.ws.send(JSON.stringify({ type: "player-joined", roomId }));
  });

  ws.send(JSON.stringify({ type: "room-joined", roomId, symbol }));

  // Inform Player X that it's their currentTurn
  broadcast(roomId, {
    type: "turn",
    symbol: room.currentTurn,
  });
}

function handleMove(ws, playerId, moveIndex) {
  const roomId = findRoomByPlayer(playerId);

  if (!roomId) return;

  const room = rooms[roomId];
  const player = room.players.find((p) => p.id === playerId);

  if (!player) return;

  if (player.symbol !== room.currentTurn) {
    ws.send(JSON.stringify({ type: "error", message: "Not your turn!" }));
    return;
  }

  if (room.board[moveIndex] !== null) {
    ws.send(JSON.stringify({ type: "error", message: "Invalid move" }));
    return;
  }

  // Update the board
  room.board[moveIndex] = player.symbol;

  //BroadCast move to other players
  broadcast(roomId, {
    type: "move",
    move: moveIndex,
    symbol: player.symbol,
  });

  //Check for win
  const winner = checkWinner(room.board);

  if (winner) {
    broadcast(roomId, { type: "game-over", winner });
    return;
  }

  // Switch turn
  room.currentTurn = room.currentTurn === "X" ? "O" : "X";

  broadcast(roomId, {
    type: "turn",
    symbol: room.currentTurn,
  });
}

function findRoomByPlayer(playerId) {
  return Object.keys(rooms).find((id) => {
    rooms[id].players.some((p) => p.id === playerId);
  });
}

function checkWinner(board) {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}
