import { lookup } from "node:dns";
import { Socket } from "node:net";

// Neon can return unreachable IPv6 addresses in some environments. Keep
// Node's address fallback, but limit its candidates to IPv4 for Neon hosts.
export function postgresStream(connectionString: string): (() => Socket) | undefined {
  const hostname = new URL(connectionString).hostname;
  if (!hostname.endsWith(".neon.tech")) return undefined;

  return () => {
    const socket = new Socket();
    const connect = socket.connect.bind(socket);
    socket.connect = ((port: number, host: string) =>
      connect({
        port,
        host,
        autoSelectFamily: true,
        lookup: (name, options, callback) => {
          lookup(name, { all: true, family: 4 }, (error, addresses) => {
            if (options.all) {
              callback(error, addresses);
              return;
            }
            const first = addresses?.[0];
            callback(error ?? (first ? null : new Error("No IPv4 address available")), first?.address ?? "", 4);
          });
        },
      })) as typeof socket.connect;
    return socket;
  };
}
