import { WebSocketServer, WebSocket } from "ws";
import jwt from "jsonwebtoken";

let wss;

export function initializeWebSocket(server) {
    wss = new WebSocketServer({ noServer: true });

    server.on("upgrade", (request, socket, head) => {
        const url = new URL(
            request.url,
            `http://${request.headers.host}`
        );

        if (url.pathname !== "/api/v1/ws") {
            socket.destroy();
            return;
        }

        const token = url.searchParams.get("token");

        if (!token) {
            socket.destroy();
            return;
        }

        try {
            const decoded = jwt.verify(
                token,
                process.env.JWT_SECRET,
                { algorithms: ["HS256"] }
            );

            wss.handleUpgrade(request, socket, head, (ws) => {
                ws.user = decoded;
                wss.emit("connection", ws, request);
            });

        } catch (error) {
            socket.destroy();
        }
    });

    wss.on("connection", (ws) => {
        console.log(
            `WebSocket connected: ${ws.user.id} (${ws.user.role})`
        );

        ws.on("close", () => {
            console.log(
                `WebSocket disconnected: ${ws.user.id}`
            );
        });
    });

    console.log("WebSocket server initialized");

    return wss;
}


// Send event to a specific user
export function sendToUser(userId, type, payload) {
    if (!wss) return;

    wss.clients.forEach((client) => {
        if (
            client.readyState === WebSocket.OPEN &&
            client.user?.id === userId
        ) {
            client.send(JSON.stringify({
                type,
                payload
            }));
        }
    });
}


// Send event to users with a specific role
export function sendToRole(role, type, payload) {
    if (!wss) return;

    wss.clients.forEach((client) => {
        if (
            client.readyState === WebSocket.OPEN &&
            client.user?.role === role
        ) {
            client.send(JSON.stringify({
                type,
                payload
            }));
        }
    });
}