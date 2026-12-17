import { logger } from '../../config/logger.js';

const clientsByUser = new Map();

function writeSseEvent(res, eventName, data) {
    try {
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
        if (typeof res.flush === 'function') {
            res.flush();
        }
    }
    catch {
        // Closed socket cleanup handled by close listener
    }
}

export const notificationBroker = {
    addClient(userId, res) {
        const uid = String(userId);
        let set = clientsByUser.get(uid);
        if (!set) {
            set = new Set();
            clientsByUser.set(uid, set);
        }
        set.add(res);

        writeSseEvent(res, 'connected', { ok: true, timestamp: new Date().toISOString() });

        const heartbeat = setInterval(() => {
            try {
                res.write(': heartbeat\n\n');
                if (typeof res.flush === 'function') {
                    res.flush();
                }
            }
            catch {
                clearInterval(heartbeat);
            }
        }, 25000);

        return () => {
            clearInterval(heartbeat);
            const existing = clientsByUser.get(uid);
            if (existing) {
                existing.delete(res);
                if (existing.size === 0) {
                    clientsByUser.delete(uid);
                }
            }
        };
    },

    pushToUser(userId, notification) {
        const uid = String(userId);
        const set = clientsByUser.get(uid);
        if (!set || set.size === 0)
            return 0;

        let delivered = 0;
        for (const res of set) {
            writeSseEvent(res, 'notification', notification);
            delivered += 1;
        }
        logger.info('Real-time notification pushed over SSE', {
            userId: uid,
            type: notification.type,
            delivered,
        });
        return delivered;
    },

    getConnectedUserCount() {
        return clientsByUser.size;
    },
};
