/**
 * Passbolt ~ Open source password manager for teams
 * Copyright (c) 2020 Passbolt SA (https://www.passbolt.com)
 *
 * Licensed under GNU Affero General Public License version 3 of the or any later version.
 * For full copyright and license information, please see the LICENSE.txt
 * Redistributions of files must retain the above copyright notice.
 *
 * @copyright     Copyright (c) 2020 Passbolt SA (https://www.passbolt.com)
 * @license       https://opensource.org/licenses/AGPL-3.0 AGPL License
 * @link          https://www.passbolt.com Passbolt(tm)
 * @since        3.4.0
 */
import { BrowserIntegrationBootstrap } from "passbolt-styleguide/src/react-web-integration/BrowserIntegrationBootstrap.js";
import Port from "../../../webAccessibleResources/js/lib/port";
import MessageService from "../service/messageService";
import ConnectPortController from "../controller/connectPortController";
import MessageEventHandler from "../message/messageEventHandler";

async function main() {
  self.destroyPassboltBrowserIntegration?.();
  const controller = new AbortController();
  const messageService = new MessageService();
  self.destroyPassboltBrowserIntegration = () => {
    controller.abort();
    messageService.dispose();
  };
  // The browser integration uses this port from both its form manager and its autofill listeners.
  const integrationPort = new Port(self.portname);
  self.port = integrationPort;
  integrationPort.on("passbolt.port.check", (requestId) => integrationPort.emit(requestId, "SUCCESS"));
  try {
    await integrationPort.connect();
  } catch (error) {
    controller.abort();
    messageService.dispose();
    throw error;
  }
  if (!controller.signal.aborted) {
    const messageEventHandler = new MessageEventHandler(messageService);
    messageEventHandler.listen("passbolt.port.connect", ConnectPortController, integrationPort);
    BrowserIntegrationBootstrap.init(controller.signal);
  }
}

main();
