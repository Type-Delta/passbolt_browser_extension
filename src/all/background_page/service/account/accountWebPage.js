/** Match vault and sign-in routes below an exact server base, including subdirectory installs. */
export function accountPageRoute(url, domain) {
  const page = new URL(url);
  const base = new URL(domain);
  if (page.origin !== base.origin || page.username || page.password) {
    return null;
  }
  const prefix = base.pathname.replace(/\/$/, "");
  const route = page.pathname.slice(prefix.length);
  return page.pathname.startsWith(prefix) && /^(?:\/?$|\/app(?:\/|$)|\/auth\/login\/?$)/.test(route) ? route : null;
}

export function vaultReturnUrl(url, domain) {
  const route = accountPageRoute(url, domain);
  if (route?.startsWith("/app")) {
    return url;
  }
  if (route?.startsWith("/auth/")) {
    const redirect = new URL(url).searchParams.get("redirect");
    if (redirect) {
      const target = new URL(redirect, url).href;
      if (accountPageRoute(target, domain)?.startsWith("/app")) {
        return target;
      }
    }
  }
  return `${domain}/app/passwords`;
}

const PAGE_STATUS_CSS = `
[data-passbolt-account-status] {
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: grid;
  place-content: center;
  padding: 24px;
  gap: 16px;
  text-align: center;
  background: Canvas;
  color: CanvasText;
  font: 16px system-ui, sans-serif;
}
html:has([data-passbolt-account-status]) iframe { visibility: hidden !important; pointer-events: none !important; }
`;

/** Remove the old vault before publishing the selected account's data. */
export async function detachAccountPage(tabId, expectedUrl) {
  await browser.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    args: [expectedUrl],
    func: (url) => {
      if (location.href === url) {
        document.querySelectorAll("iframe").forEach((frame) => frame.remove());
      }
    },
  });
}

/** Show the progress of the current navigation or the reload action on an old vault. */
export async function showAccountPageStatus(tabId, url, message, reloadLabel = null, onlyIfShown = false) {
  const target = { tabId, frameIds: [0] };
  try {
    await browser.scripting.insertCSS({ target, css: PAGE_STATUS_CSS });
    await browser.scripting.executeScript({
      target,
      args: [url, message, reloadLabel, onlyIfShown],
      func: renderAccountPageStatus,
    });
  } catch {
    // The tab may have navigated or closed during the account change.
  }
}

function renderAccountPageStatus(expectedUrl, text, buttonLabel, onlyIfShown) {
  if (location.href !== expectedUrl) {
    return;
  }
  const previous = document.querySelector("[data-passbolt-account-status]");
  if (onlyIfShown && !previous) {
    return;
  }
  previous?.remove();
  document.querySelectorAll("iframe").forEach((frame) => {
    frame.style.setProperty("visibility", "hidden", "important");
    frame.style.setProperty("pointer-events", "none", "important");
  });
  const overlay = document.createElement("div");
  overlay.dataset.passboltAccountStatus = "";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = text;
  overlay.append(status);
  if (buttonLabel) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = buttonLabel;
    button.addEventListener("click", () => location.reload());
    overlay.append(button);
  }
  document.documentElement.append(overlay);
}
