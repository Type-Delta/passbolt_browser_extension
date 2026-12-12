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
import WebNavigationService from "./webNavigationService";
import SavedAccountsService from "../account/savedAccountsService";
import SavedAccountRegistry from "../account/savedAccountRegistry";
import AccountOnboardingPagemod from "../../pagemod/accountOnboardingPagemod";

describe("NavigationService", () => {
  beforeEach(async () => {
    jest.resetModules();
    jest.restoreAllMocks();
    jest.spyOn(PortManager, "onTabRemoved").mockResolvedValue();
    jest.spyOn(PagemodManager, "exec").mockResolvedValue();
    jest.spyOn(SavedAccountsService, "pending").mockResolvedValue(null);
    jest.spyOn(SavedAccountRegistry, "read").mockResolvedValue({ accounts: [], active_account_id: null });
    browser.tabs.get.mockImplementation(async (id) => ({ id, url: "https://localhost", active: true }));
    jest.spyOn(AccountOnboardingPagemod, "openFromPage").mockResolvedValue(false);
    browser.windows.get.mockResolvedValue({ focused: true });
  });

  describe("NavigationService::exec", () => {
    it("Should remove port and exec pagemod manager", async () => {
      expect.assertions(2);
      // data mocked
      const frameDetails = {
        url: "https://localhost",
        tabId: 1234,
        frameId: 0,
      };
      // process
      await WebNavigationService.exec(frameDetails);
      // expectations
      expect(PortManager.onTabRemoved).toHaveBeenCalledWith(frameDetails.tabId);
      expect(PagemodManager.exec).toHaveBeenCalledWith(frameDetails);
    });

    it("Should exec nothing when frameId is not 0", async () => {
      expect.assertions(2);
      // data mocked
      const frameDetails = {
        url: "https://localhost",
        tabId: 1234,
        frameId: 1234,
      };
      // process
      await WebNavigationService.exec(frameDetails);
      // expectations
      expect(PortManager.onTabRemoved).not.toHaveBeenCalled();
      expect(PagemodManager.exec).not.toHaveBeenCalledWith(frameDetails);
    });

    it("switches a saved server on navigation and resumes its vault", async () => {
      const active = { id: "a", domain: "https://one.test" };
      const target = { id: "b", domain: "https://two.test/passbolt" };
      const url = `${target.domain}/auth/login?redirect=%2Fpassbolt%2Fapp%2Fpasswords%3Ffilter%3Dmine`;
      jest
        .spyOn(SavedAccountRegistry, "read")
        .mockResolvedValue({ accounts: [active, target], active_account_id: active.id });
      jest.spyOn(SavedAccountRegistry, "account").mockImplementation((account) => account);
      jest
        .spyOn(SavedAccountsService, "switch")
        .mockResolvedValue({ url: `${target.domain}/app/passwords`, requires_unlock: false });
      jest.spyOn(browser.scripting, "executeScript").mockResolvedValue([]);
      browser.tabs.get.mockResolvedValue({ id: 1234, url, active: true });

      await WebNavigationService.exec({ tabId: 1234, frameId: 0, url });

      expect(SavedAccountsService.switch).toHaveBeenCalledWith(target.id);
      expect(browser.scripting.executeScript).toHaveBeenCalledWith(
        expect.objectContaining({
          args: [url, `Switching Passbolt to ${target.domain}…`, null, false, expect.any(String)],
        }),
      );
      expect(browser.tabs.update).toHaveBeenCalledWith(1234, { url: `${target.domain}/app/passwords?filter=mine` });
      expect(PagemodManager.exec).not.toHaveBeenCalled();
    });

    it("keeps the active account when a different server finishes loading in the background", async () => {
      const active = { id: "a", domain: "https://one.test" };
      const target = { id: "b", domain: "https://two.test" };
      const url = `${target.domain}/app/passwords`;
      jest
        .spyOn(SavedAccountRegistry, "read")
        .mockResolvedValue({ accounts: [active, target], active_account_id: active.id });
      jest.spyOn(SavedAccountRegistry, "account").mockImplementation((account) => account);
      jest.spyOn(SavedAccountsService, "switch");
      jest.spyOn(browser.scripting, "executeScript").mockResolvedValue([]);
      browser.tabs.get.mockResolvedValue({ id: 1234, url, active: false });

      await WebNavigationService.exec({ tabId: 1234, frameId: 0, url });

      expect(SavedAccountsService.switch).not.toHaveBeenCalled();
      expect(browser.scripting.executeScript).toHaveBeenCalledWith(
        expect.objectContaining({
          args: [
            url,
            `Passbolt is active on ${active.domain}. Reload this page to switch to ${target.domain}.`,
            "Reload page",
            false,
            expect.any(String),
          ],
        }),
      );
    });
  });
});
