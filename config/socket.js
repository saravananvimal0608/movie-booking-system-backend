import { Server } from 'socket.io';

const LOCK_TTL_MS = 5 * 60 * 1000; // 5 minutes

// seatLocks[key] = { socketId, expiresAt, timer }
const seatLocks = {};

const releaseLock = (io, key, ownerSocketId) => {
    const lock = seatLocks[key];
    // Stale-timer guard: only release if the lock still belongs to the same socket
    if (!lock || lock.socketId !== ownerSocketId) return;

    clearTimeout(lock.timer);
    delete seatLocks[key];

    const [showId, seatId] = key.split(':');
    io.to(showId).emit('seat-unlocked', { seatId });
};

export const initSocket = (server, app) => {
    const io = new Server(server, {
        cors: {
            origin: '*',
            methods: ['GET', 'POST', 'PUT', 'DELETE'],
        },
    });

    io.on('connection', (socket) => {
        console.log('User connected:', socket.id);

        socket.on('join-show', (showId) => {
            socket.join(showId);
        });

        socket.on('seat-lock', ({ showId, seatId }) => {
            const key = `${showId}:${seatId}`;
            const existing = seatLocks[key];

            // Already locked by someone else
            if (existing && existing.socketId !== socket.id) {
                socket.emit('seat-lock-failed', { seatId });
                return;
            }

            // Same user re-locking the same seat — ignore (no duplicate timer)
            if (existing && existing.socketId === socket.id) {
                socket.emit('seat-lock-success', { seatId, expiresAt: existing.expiresAt });
                return;
            }

            // Clear any leftover timer just in case
            if (existing) clearTimeout(existing.timer);

            const expiresAt = Date.now() + LOCK_TTL_MS;
            const timer = setTimeout(() => releaseLock(io, key, socket.id), LOCK_TTL_MS);

            seatLocks[key] = { socketId: socket.id, expiresAt, timer };

            socket.to(showId).emit('seat-locked', { seatId });
            socket.emit('seat-lock-success', { seatId, expiresAt });
        });

        socket.on('seat-unlock', ({ showId, seatId }) => {
            const key = `${showId}:${seatId}`;
            const lock = seatLocks[key];
            if (lock && lock.socketId === socket.id) {
                clearTimeout(lock.timer);
                delete seatLocks[key];
                socket.to(showId).emit('seat-unlocked', { seatId });
            }
        });

        socket.on('disconnect', () => {
            console.log('User disconnected:', socket.id);
            for (const key of Object.keys(seatLocks)) {
                if (seatLocks[key].socketId === socket.id) {
                    releaseLock(io, key, socket.id);
                }
            }
        });
    });

    app.set('io', io);
};
