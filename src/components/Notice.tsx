export function Notice({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const get = (key: string) => {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const error = get("error");
  const success = get("success");
  const added = get("added");
  const coupon = get("coupon");
  const welcome = get("welcome");
  const sent = get("sent");
  const devLinkRaw = get("devLink");
  const devLink =
    devLinkRaw &&
    devLinkRaw.startsWith("/") &&
    !devLinkRaw.startsWith("//") &&
    !devLinkRaw.includes("\\") &&
    !/[\u0000-\u001f\u007f]/.test(devLinkRaw)
      ? devLinkRaw
      : null;

  let tone = "info";
  let message = "";
  if (error) {
    tone = "error";
    message = error;
  } else if (success) {
    tone = "success";
    message = success;
  } else if (added) {
    tone = "success";
    message = "Product added to your cart.";
  } else if (coupon) {
    tone = "success";
    message = "Coupon applied.";
  } else if (welcome) {
    tone = "success";
    message = "Welcome to NEXUS SHOP.";
  } else if (sent) {
    tone = "success";
    message = "If that email is registered, a reset link has been queued.";
  }

  if (!message && !devLink) return null;

  return (
    <div style={{ marginBottom: 18 }}>
      {message && <div className={`notice ${tone}`}>{message}</div>}
      {devLink && (
        <div className="notice warning" style={{ marginTop: 8 }}>
          <div>
            <strong>Development email preview.</strong> No email provider is
            configured, so the reset link is shown here only in development.
            <div style={{ marginTop: 6 }}>
              <a className="link" href={devLink}>Open reset link</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
