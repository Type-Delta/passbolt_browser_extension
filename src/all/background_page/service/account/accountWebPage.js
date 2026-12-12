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
  background: var(--authentication-background, #F0F0F0) !important;
}
[data-passbolt-account-status] {
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: grid;
  place-items: center;
  padding: clamp(20px, 5vw, 64px);
  box-sizing: border-box;
  background: var(--authentication-background, #F0F0F0);
  color: var(--Text-and-icons-Main-text, #333333);
  font: 15px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
[data-passbolt-account-status] .passbolt-status-card {
  width: min(100%, 480px);
  box-sizing: border-box;
  padding: clamp(28px, 5vw, 40px);
  border: 1px solid var(--default-border, #DDDDDD);
  border-radius: var(--Button-border-radius, 4px);
  background: var(--default-background, #FFFFFF);
  box-shadow: 0 2px 12px rgba(51, 51, 51, .14);
  text-align: center;
}
[data-passbolt-account-status] .passbolt-status-mark {
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  margin: 0 auto 20px;
  border-radius: var(--Button-border-radius, 4px);
  background: var(--healthcheck-info, #AAD2F9);
  color: var(--bleu-de-france, #2894DF);
}
[data-passbolt-account-status] .passbolt-status-mark img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}
[data-passbolt-account-status] h1 {
  margin: 0 0 10px;
  color: var(--Text-and-icons-Main-text, #333333);
  font-size: clamp(20px, 3vw, 24px);
  line-height: 1.2;
  letter-spacing: -.02em;
}
[data-passbolt-account-status] p {
  max-width: 42ch;
  margin: 0 auto 26px;
  color: var(--Text-and-icons-Secondary-text, #666666);
}
[data-passbolt-account-status] button {
  width: 100%;
  min-height: 44px;
  padding: 10px 18px;
  border: 0;
  border-radius: var(--Button-border-radius, 4px);
  background: var(--Primary-button-Primary-button-background, #2A9CEB);
  color: var(--Primary-button-Primary-button-text, #FFFFFF);
  font: inherit;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px var(--Primary-button-Primary-button-border, #2894DF);
  cursor: pointer;
}
[data-passbolt-account-status] button:hover { background: var(--bleu-de-france, #2894DF); }
[data-passbolt-account-status] button:focus-visible { outline: 2px solid var(--States-Focus, #2894DF); outline-offset: 2px; }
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
      args: [
        url,
        message,
        reloadLabel,
        onlyIfShown,
        browser.runtime.getURL("/webAccessibleResources/img/icons/icon-48.png"),
      ],
      func: renderAccountPageStatus,
    });
  } catch {
    // The tab may have navigated or closed during the account change.
  }
}

function renderAccountPageStatus(expectedUrl, text, buttonLabel, onlyIfShown, iconUrl) {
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
  const icon = document.createElement("img");
  icon.src = iconUrl;
  icon.alt = "";
  mark.append(icon);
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
