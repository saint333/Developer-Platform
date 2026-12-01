import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { NotificationCenter, type NotificationItem } from "./notification-center";

const initialNotifications: NotificationItem[] = [
  {
    id: "1",
    title: "Nuevo miembro",
    description: "Ada se unió al equipo.",
    time: "hace 2 h",
  },
  {
    id: "2",
    title: "Despliegue completado",
    description: "La versión 0.2.0 está en producción.",
    time: "hace 5 h",
    read: true,
  },
  {
    id: "3",
    title: "Nueva solicitud de acceso",
    time: "ayer",
  },
];

const meta = {
  title: "Composed/Feedback",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

function NotificationDemo() {
  const [notifications, setNotifications] = useState(initialNotifications);

  return (
    <NotificationCenter
      notifications={notifications}
      onMarkAllRead={() => {
        setNotifications((current) => current.map((item) => ({ ...item, read: true })));
      }}
    />
  );
}

export const Notifications: Story = {
  render: () => <NotificationDemo />,
};

export const AllRead: Story = {
  name: "All read",
  render: () => (
    <NotificationCenter
      notifications={initialNotifications.map((item) => ({ ...item, read: true }))}
      onMarkAllRead={() => undefined}
    />
  ),
};

export const Empty: Story = {
  render: () => <NotificationCenter notifications={[]} />,
};
