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
html[data-passbolt-status-page], html[data-passbolt-status-page] body {
  min-height: 100%;
  margin: 0;
  background: #f5f7fb !important;
}
[data-passbolt-account-status] {
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: grid;
  place-items: center;
  padding: clamp(20px, 5vw, 64px);
  box-sizing: border-box;
  background: #f5f7fb;
  color: #172033;
  font: 15px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
[data-passbolt-account-status] .passbolt-status-card {
  width: min(100%, 480px);
  box-sizing: border-box;
  padding: clamp(28px, 5vw, 40px);
  border: 1px solid #dbe2ec;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 18px 48px rgba(30, 48, 79, .12);
  text-align: center;
}
[data-passbolt-account-status] .passbolt-status-mark {
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  margin: 0 auto 20px;
  border-radius: 50%;
  background: #e8f0ff;
  color: #1d5bbf;
}
[data-passbolt-account-status] .passbolt-status-mark::before {
  content: "";
  width: 16px;
  height: 16px;
  border: 3px solid currentColor;
  border-radius: 50%;
  box-shadow: 0 0 0 5px #e8f0ff;
}
[data-passbolt-account-status] h1 {
  margin: 0 0 10px;
  color: #172033;
  font-size: clamp(20px, 3vw, 24px);
  line-height: 1.2;
  letter-spacing: -.02em;
}
[data-passbolt-account-status] p {
  max-width: 42ch;
  margin: 0 auto 26px;
  color: #536176;
}
[data-passbolt-account-status] button {
  width: 100%;
  min-height: 44px;
  padding: 10px 18px;
  border: 0;
  border-radius: 8px;
  background: #1d5bbf;
  color: #fff;
  font: inherit;
  font-weight: 650;
  cursor: pointer;
}
[data-passbolt-account-status] button:hover { background: #164a9d; }
[data-passbolt-account-status] button:focus-visible { outline: 3px solid #8db8ff; outline-offset: 3px; }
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
  document.documentElement.dataset.passboltStatusPage = "";
  const overlay = document.createElement("div");
  overlay.dataset.passboltAccountStatus = "";
  overlay.setAttribute("role", "alert");
  const card = document.createElement("section");
  card.className = "passbolt-status-card";
  const mark = document.createElement("div");
  mark.className = "passbolt-status-mark";
  mark.setAttribute("aria-hidden", "true");
  const heading = document.createElement("h1");
  heading.textContent = text.startsWith("Switching") ? "Switching Passbolt server" : "This page needs a reload";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = text;
  card.append(mark, heading, status);
  if (buttonLabel) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = buttonLabel;
    button.addEventListener("click", () => location.reload());
    card.append(button);
  }
  overlay.append(card);
  document.documentElement.append(overlay);
}
