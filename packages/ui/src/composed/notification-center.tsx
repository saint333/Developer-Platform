"use client";

import { Bell } from "lucide-react";

import { cn } from "../lib/utils";
import { Button } from "../primitives/button";
import { Popover, PopoverContent, PopoverTrigger } from "../primitives/popover";

export type NotificationItem = {
  id: string;
  title: string;
  description?: string;
  time?: string;
  read?: boolean;
};

export type NotificationCenterProps = {
  notifications: NotificationItem[];
  onMarkAllRead?: () => void;
  emptyMessage?: string;
  className?: string;
};

export function NotificationCenter({
  notifications,
  onMarkAllRead,
  emptyMessage = "No tienes notificaciones",
  className,
}: NotificationCenterProps) {
  const unread = notifications.filter((item) => !item.read).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("relative", className)} aria-label="Notificaciones">
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold text-destructive-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-medium text-foreground">Notificaciones</p>
          {onMarkAllRead && unread > 0 ? (
            <Button variant="link" size="sm" onClick={onMarkAllRead}>
              Marcar como leídas
            </Button>
          ) : null}
        </div>
        {notifications.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          <ul className="max-h-72 overflow-y-auto">
            {notifications.map((item) => (
              <li
                key={item.id}
                className={cn(
                  "flex flex-col gap-0.5 border-b border-border px-4 py-3 last:border-0",
                  !item.read && "bg-accent/40",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  {!item.read ? (
                    <span className="mt-1 size-2 shrink-0 rounded-full bg-primary" aria-label="No leída" />
                  ) : null}
                </div>
                {item.description ? (
                  <p className="text-xs text-muted-foreground">{item.description}</p>
                ) : null}
                {item.time ? <p className="text-xs text-muted-foreground">{item.time}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
