import Link from "next/link";
import { Search, Users } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { queryAll } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { formatDate } from "@/lib/format";
import { escapeLike } from "@/lib/validation";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Customers" };

type Customer = {
  id: number; name: string; email: string; account_status: string;
  created_at: string; order_count: number; roles: string | null;
};

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.customersManage);
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const status = typeof params.status === "string" ? params.status : "";
  const where = ["1=1"];
  const values: string[] = [];
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where.push("(u.name ILIKE ? ESCAPE '\\' OR u.email ILIKE ? ESCAPE '\\')");
    values.push(pattern, pattern);
  }
  if (status) { where.push("u.account_status = ?"); values.push(status); }
  const customers = await queryAll<Customer>(
    `SELECT u.id, u.name, u.email, u.account_status, u.created_at,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count,
            (SELECT STRING_AGG(r.name, ', ') FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id) AS roles
     FROM users u WHERE ${where.join(" AND ")} ORDER BY u.created_at DESC, u.id DESC LIMIT 200`,
    values,
  );

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">PEOPLE</span>
          <h1>Customers</h1>
          <p>Search customer accounts and order history. Passwords and payment secrets are never exposed.</p>
        </div>
      </div>
      <Notice searchParams={params} />
      <div className="table-wrap">
        <div className="table-toolbar">
          <form method="get" action="/admin/customers">
            <div className="search-form">
              <Search size={14} />
              <input className="input" name="q" defaultValue={q} placeholder="Search name or email…" aria-label="Search customers" />
            </div>
            <select name="status" className="select" defaultValue={status} aria-label="Account status" style={{ width: 150 }}>
              <option value="">All accounts</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <button className="btn btn-secondary btn-sm" type="submit">Filter</button>
            <Link href="/admin/customers" className="btn btn-ghost btn-sm">Reset</Link>
          </form>
          <span className="muted tiny">{customers.length} accounts</span>
        </div>
        {customers.length === 0 ? (
          <div className="empty-state" style={{ margin: 14 }}>
            <span className="icon"><Users size={22} /></span>
            <h3>No customers matched</h3>
            <p>Change the search or status filter.</p>
          </div>
        ) : (
          <table className="data-table">
            <thead><tr><th>Customer</th><th>Joined</th><th>Orders</th><th>Access</th><th>Account</th><th></th></tr></thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td className="primary-cell">{customer.name}<span className="sub">{customer.email}</span></td>
                  <td>{formatDate(customer.created_at)}</td>
                  <td>{customer.order_count}</td>
                  <td>{customer.roles || <span className="muted">Customer</span>}</td>
                  <td><StatusBadge status={customer.account_status} /></td>
                  <td><Link href={`/admin/customers/${customer.id}`} className="btn btn-ghost btn-sm">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
