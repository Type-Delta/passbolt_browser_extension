/**
 * Passbolt ~ Open source password manager for teams
 * Copyright (c) 2023 Passbolt SA (https://www.passbolt.com)
 *
 * Licensed under GNU Affero General Public License version 3 of the or any later version.
 * For full copyright and license information, please see the LICENSE.txt
 * Redistributions of files must retain the above copyright notice.
 *
 * @copyright     Copyright (c) 2023 Passbolt SA (https://www.passbolt.com)
 * @license       https://opensource.org/licenses/AGPL-3.0 AGPL License
 * @link          https://www.passbolt.com Passbolt(tm)
 * @since         4.0.0
 */
import PortManager from "../../sdk/port/portManager";
import PagemodManager from "../../pagemod/pagemodManager";

import SavedAccountsService from "../account/savedAccountsService";
import SavedAccountRegistry from "../account/savedAccountRegistry";
import AccountOnboardingPagemod from "../../pagemod/accountOnboardingPagemod";
import BrowserTabService from "../ui/browserTab.service";
import { accountPageRoute, showAccountPageStatus, vaultReturnUrl } from "../account/accountWebPage";

class WebNavigationService {
  /**
   * Execute the navigation service process
   * @param frameDetails
   * @returns {Promise<void>}
   */
  static async exec(frameDetails) {
    if (frameDetails.frameId !== 0) {
      return;
    }
    if (await SavedAccountsService.onPendingNavigation(frameDetails)) {
      return;
    }
    const { tabId, url } = frameDetails;
    if (url.startsWith("https://") && (await this.handleAccountPage(tabId, url))) {
      return;
    }
    // Remove port and worker in session storage if the user navigate
    await PortManager.onTabRemoved(frameDetails.tabId);
    // Process to detect a pagemod and inject CSS, JS files
    await PagemodManager.exec(frameDetails);
  }

  static async handleAccountPage(tabId, url) {
    const state = await SavedAccountRegistry.read();
    const accounts = state.accounts.map((dto) => SavedAccountRegistry.account(dto));
    const active = accounts.find((account) => account.id === state.active_account_id);
    const target = accounts
      .filter((account) => accountPageRoute(url, account.domain) !== null)
      .sort((first, second) => second.domain.length - first.domain.length)[0];
    if (target && target.domain === active?.domain) {
      return false;
    }
    const tab = await BrowserTabService.getById(tabId).catch(() => null);
    if (!tab || tab.url !== url) {
      return false;
    }
    const pending = await SavedAccountsService.pending();
    const foreground = tab.active && (await browser.windows.get(tab.windowId).catch(() => null))?.focused;
    if (!target) {
      return !pending && tab.active && (await AccountOnboardingPagemod.openFromPage(tab));
    }
    if (pending || !foreground) {
      const message = active
        ? `Passbolt is active on ${active.domain}. Reload this page to switch to ${target.domain}.`
        : "Finish signing in to Passbolt, then reload this page.";
      await showAccountPageStatus(tabId, url, message, "Reload page");
      return true;
    }
    await showAccountPageStatus(tabId, url, `Switching Passbolt to ${target.domain}…`);
    try {
      const result = await SavedAccountsService.switch(target.id);
      const current = await BrowserTabService.getById(tabId).catch(() => null);
      if (current?.url === url) {
        if (result.url.endsWith("/mfa/verify/totp")) {
          await SavedAccountsService.navigate(result, { tab });
        } else if (!result.requires_unlock && accountPageRoute(url, target.domain)?.startsWith("/auth/")) {
          await browser.tabs.update(tabId, { url: vaultReturnUrl(url, target.domain) });
        } else {
          await browser.tabs.reload(tabId);
        }
      }
    } catch {
      await showAccountPageStatus(tabId, url, `Could not switch Passbolt to ${target.domain}.`, "Reload page");
    }
    return true;
  }
}

export default WebNavigationService;
