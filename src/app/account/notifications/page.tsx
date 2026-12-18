import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { isSafeInternalPath } from "@/lib/validation";
import { markNotificationReadAction, markNotificationsReadAction } from "@/lib/actions/account";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser("/account/notifications");
  const notifications = await queryAll<{
    id: number;
    title: string;
    message: string;
    link: string | null;
    is_read: number;
    created_at: string;
  }>(
    "SELECT id, title, message, link, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 100",
    [user.id],
  );
  const unread = notifications.filter((item) => !item.is_read).length;

  return (
    <>
      <div className="account-hero">
        <div>
          <span className="eyebrow">INBOX</span>
          <h1>Notifications</h1>
          <p>Order updates, support replies and account notices.</p>
        </div>
        {unread > 0 && (
          <form action={markNotificationsReadAction}>
            <button className="btn btn-secondary btn-sm" type="submit"><CheckCheck size={14} /> Mark all read</button>
          </form>
        )}
      </div>
      {notifications.length === 0 ? (
        <div className="empty-state">
          <span className="icon"><Bell size={22} /></span>
          <h3>No notifications</h3>
          <p>Updates about orders and support will appear here.</p>
        </div>
      ) : (
        <div className="list-stack">
          {notifications.map((item) => (
            <div className="list-row" key={item.id} style={{ borderColor: item.is_read ? undefined : "rgba(83,109,254,.3)" }}>
              <div className="main">
                <strong>{item.title} {!item.is_read && <span className="badge purple" style={{ marginLeft: 6 }}>New</span>}</strong>
                <span>{item.message} · {formatDateTime(item.created_at)}</span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {!item.is_read && (
                  <form action={markNotificationReadAction}>
                    <input type="hidden" name="notificationId" value={item.id} />
                    <button type="submit" className="btn btn-ghost btn-sm">Mark read</button>
                  </form>
                )}
                {item.link && isSafeInternalPath(item.link) && (
                  <Link href={item.link} className="btn btn-ghost btn-sm">Open</Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
