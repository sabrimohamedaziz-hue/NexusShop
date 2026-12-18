import { requireUser } from "@/lib/auth";
import { StoreFooter, StoreHeader } from "@/components/StoreChrome";
import { AccountNav } from "@/components/AccountNav";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/account");
  return (
    <>
      <StoreHeader />
      <main className="section-sm">
        <div className="container">
          <div className="account-shell">
            <AccountNav user={{ name: user.name, email: user.email, roles: user.roles }} />
            <div className="account-content">{children}</div>
          </div>
        </div>
      </main>
      <StoreFooter />
    </>
  );
}
