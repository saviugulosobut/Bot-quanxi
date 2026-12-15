'use strict';
const { LocalAuth } = require('whatsapp-web.js');
class ChromeLocalAuth extends LocalAuth {
  async afterBrowserInitialized() {
    await super.afterBrowserInitialized();
    // The WhatsApp capabilities page recognizes Chrome's version token.
    // Keep the version and platform of the actual Chromium executable.
    const userAgent = await this.client.pupBrowser.userAgent();
    if (userAgent.includes('HeadlessChrome/')) {
      await this.client.pupPage.setUserAgent(
        userAgent.replace('HeadlessChrome/', 'Chrome/'),
      );
    }
  }
}
module.exports = { ChromeLocalAuth };
