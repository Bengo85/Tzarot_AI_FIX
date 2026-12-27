const express = require('express');
const http = require('http');
const path = require('path');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);

app.use(express.static(path.join(__dirname, 'public')));

const io = socketIo(server, {
    cors: {
        origin: '*',
    },
    ipv6Only: false
});

const STOP = 500;
const DICE_COUNT = 8;

function createInitialState(points = []) {
    return {
        initialized: false,

        diceValues: [],
        lockedDice: new Array(DICE_COUNT).fill(0),
        card: -1,

        island: false,
        noMoreIsland: false,
        skulls: 0,
        witch: false,
        witchUsed: false,
        stormOneReRoll: false,
        rolls: 0,
        battleWon: 0,
        treasureLastCounter: new Array(DICE_COUNT).fill(0),
        savedTreasure: new Array(DICE_COUNT).fill(0),

        points,
        turn: points.length > 0 ? 0 : -1,
        win: false,
        immediate: false,
        turnPoints: 0,
        winnerID: "",
        stopperID: "",
        gameOver: false
    };
}

let state = createInitialState();
const ids = [];
let players = 0;
let waitingForRestart = false;

function resetState() {
    const oldPoints = state.points.map(() => 0);
    state = createInitialState(oldPoints);
}

function findMax() {
    if (players === 0) return -Infinity;
    let maxScore = state.points[0];
    for (let i = 1; i < players; i++) {
        if (state.points[i] > maxScore) {
            maxScore = state.points[i];
        }
    }
    return maxScore;
}

function updateAll() {
    console.log("State:", state);

    if (!state.gameOver) {
        io.emit("updateStateSockets", state);
        return;
    }

    let maxIndex = 0;
    let winnerIDs = [];

    if (state.immediate && state.winnerID) {
        const immIndex = ids.indexOf(state.winnerID);
        maxIndex = immIndex !== -1 ? immIndex : 0;
        winnerIDs = [state.winnerID];
    } else if (players > 0) {
        const maxScore = findMax();
        const stopperIndex = ids.indexOf(state.stopperID);

        for (let i = 0; i < players; i++) {
            if (state.points[i] === maxScore) {
                winnerIDs.push(ids[i]);
            }
        }

        // If tied for highest score, the stopper (first to trigger end game) is the real winner;
        // otherwise the first player in index order with the max score wins.
        if (stopperIndex !== -1 && state.points[stopperIndex] === maxScore) {
            maxIndex = stopperIndex;
        } else {
            maxIndex = ids.indexOf(winnerIDs[0]);
        }
        state.winnerID = ids[maxIndex];
    }

    io.emit("notify", maxIndex, state.winnerID, ids, winnerIDs);

    resetState();
    waitingForRestart = true;
    if (ids.length > 0) {
        io.to(ids[0]).emit("restartPower");
    }
}

function emitPlayerIds() {
    for (let i = 0; i < ids.length; i++) {
        io.to(ids[i]).emit("newID", ids[i], i, STOP);
    }
}

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);
    state.points.push(0);
    ids.push(socket.id);
    if (state.turn === -1) {
        state.turn = 0;
    }

    socket.emit("newID", socket.id, players++, STOP);
    if (!waitingForRestart) {
        io.emit('updateStateSockets', state);
        io.emit("updateRedLocked", state.lockedDice);
    }

    socket.on('updateState', (newState) => {
        if (waitingForRestart) return;
        console.log("New state:", newState);
        // Preserve active stopper unless the round explicitly ended
        const prevStopperID = state.stopperID;
        const prevWinnerID = state.winnerID;
        state = newState;
        if (prevStopperID !== "" && state.stopperID === "" && !state.gameOver) {
            state.stopperID = prevStopperID;
            state.winnerID = prevWinnerID;
        }
        updateAll();
    });

    socket.on("startOver", () => {
        waitingForRestart = false;
        resetState();
        console.log(state);
        io.emit("updateStateSockets", state);
    });

    socket.on("updateLocked", (redLockedDice) => {
        if (waitingForRestart) return;
        state.lockedDice = redLockedDice;
        io.sockets.emit("updateRedLocked", redLockedDice);
    });

    socket.on("updatePoints", (newState) => {
        if (waitingForRestart) return;
        const prevStopperID = state.stopperID;
        const prevWinnerID = state.winnerID;
        state = newState;
        if (prevStopperID !== "" && state.stopperID === "") {
            state.stopperID = prevStopperID;
            state.winnerID = prevWinnerID;
        }

        const senderIndex = ids.indexOf(socket.id);
        const reachedStop = state.win || (senderIndex !== -1 && state.points[senderIndex] >= STOP);
        if (reachedStop && state.stopperID === "") {
            state.win = true;
            state.winnerID = socket.id;
            state.stopperID = socket.id;
        }
        updateAll();
    });

    socket.on("next", () => {
        if (waitingForRestart || players === 0) return;

        state.turn = (state.turn + 1) % players;
        console.log(ids);
        if (state.stopperID !== "" && ids[state.turn] === state.stopperID) {
            if (findMax() >= STOP) {
                state.gameOver = true;
            } else {
                state.gameOver = false;
                state.win = false;
                state.winnerID = "";
                state.stopperID = "";
            }
        }
        state.initialized = false;
        updateAll();
    });

    socket.on("subOthers", (amount, playerIndex) => {
        if (waitingForRestart) return;
        for (let i = 0; i < players; i++) {
            if (i === playerIndex) continue;
            state.points[i] -= amount;
        }
        updateAll();
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        const removeIndex = ids.indexOf(socket.id);
        if (removeIndex === -1) return;

        const wasStopper = state.stopperID === socket.id;

        if (state.turn === removeIndex) {
            state.initialized = false;
        }

        state.points.splice(removeIndex, 1);
        ids.splice(removeIndex, 1);
        players--;

        if (players === 0) {
            waitingForRestart = false;
            state = createInitialState();
            return;
        }

        if (waitingForRestart) {
            emitPlayerIds();
            io.to(ids[0]).emit("restartPower");
            return;
        }

        if (state.turn > removeIndex) {
            state.turn--;
        }
        if (state.turn >= players) {
            state.turn = 0;
            state.initialized = false;
        }

        if (wasStopper) {
            if (findMax() >= STOP) {
                state.stopperID = ids[state.turn];
                state.winnerID = ids[state.turn];
            } else {
                state.stopperID = "";
                state.winnerID = "";
                state.win = false;
            }
        }

        emitPlayerIds();
        updateAll();
    });
});

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';
server.listen(PORT, HOST, () => {
    console.log(`Server is running on your local ip at port ${PORT}`);
});
