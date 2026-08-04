"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { getSocket } from "@/lib/socket-client";

type Status = "connecting" | "online" | "offline";

export function SocketHealth() {
  const [status, setStatus] = useState<Status>("connecting");
  const [roundTripMs, setRoundTripMs] = useState<number | null>(null);
  const [clockSkewMs, setClockSkewMs] = useState<number | null>(null);
  const [viewer, setViewer] = useState<string>("—");

  useEffect(() => {
    const socket = getSocket();
    const sentAt = new Map<string, number>();

    const ping = () => {
      const roundTripId = crypto.randomUUID();
      sentAt.set(roundTripId, performance.now());
      socket.emit("health:ping", { roundTripId });
    };

    const onConnect = () => {
      setStatus("online");
      ping();
    };
    const onDisconnect = () => setStatus("offline");

    const onPong: Parameters<typeof socket.on<"health:pong">>[1] = ({
      serverTime,
      roundTripId,
      viewer: who,
    }) => {
      const started = sentAt.get(roundTripId);
      if (started === undefined) return;
      sentAt.delete(roundTripId);

      const rtt = performance.now() - started;
      setRoundTripMs(Math.round(rtt));
      // Расхождение часов клиента и сервера с поправкой на половину RTT.
      // На этапе 5 по нему будем корректировать отрисовку таймера вопроса.
      setClockSkewMs(Math.round(Date.now() - (serverTime + rtt / 2)));
      // Кем сокет видит нас по куке — проверка, что сессия доехала до рукопожатия
      setViewer(
        who
          ? `${who.name} (${who.role === "ORGANIZER" ? "организатор" : "участник"})`
          : "гость",
      );
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("health:pong", onPong);

    if (socket.connected) onConnect();
    const interval = setInterval(ping, 5000);

    return () => {
      clearInterval(interval);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("health:pong", onPong);
    };
  }, []);

  const label: Record<Status, string> = {
    connecting: "подключаемся…",
    online: "соединение установлено",
    offline: "соединение потеряно",
  };

  const dotColor: Record<Status, string> = {
    connecting: "bg-accent",
    online: "bg-success",
    offline: "bg-destructive",
  };

  return (
    <Card>
      <div className="flex items-center gap-2">
        <span
          className={`size-2.5 rounded-full ${dotColor[status]}`}
          aria-hidden
        />
        <span className="font-semibold">WebSocket — {label[status]}</span>
      </div>

      <dl className="tabular text-muted-foreground mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt>Round-trip</dt>
        <dd>{roundTripMs === null ? "—" : `${roundTripMs} мс`}</dd>
        <dt>Расхождение часов</dt>
        <dd>{clockSkewMs === null ? "—" : `${clockSkewMs} мс`}</dd>
        <dt>Сокет видит нас как</dt>
        <dd>{viewer}</dd>
      </dl>
    </Card>
  );
}
