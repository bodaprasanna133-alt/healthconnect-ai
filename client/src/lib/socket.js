import { io } from "socket.io-client";

let socketInstance = null;

export function getSocket() {
  if (!socketInstance) {
    const serverUrl =
      import.meta.env.VITE_SOCKET_URL ||
      (
        import.meta.env.VITE_API_URL ||
        import.meta.env.VITE_API_BASE_URL ||
        "http://localhost:5000/api"
      ).replace(/\/api\/?$/, "");

    const token = localStorage.getItem("healthconnect_token");

    socketInstance = io(serverUrl, {
      auth: { token },
      autoConnect: false,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
      transports: ["websocket", "polling"],
    });
  }

  return socketInstance;
}

export function connectSocket() {
  const socket = getSocket();
  const token = localStorage.getItem("healthconnect_token");
  socket.auth = { token };

  if (!socket.connected) {
    socket.connect();
  }

  return socket;
}

export function disconnectSocket() {
  if (socketInstance && socketInstance.connected) {
    socketInstance.disconnect();
  }
}
