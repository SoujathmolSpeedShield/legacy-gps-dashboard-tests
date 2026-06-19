class LegacyLoginPage {
  visit() {
    return cy.wrap(null)
      .then(() => {
        return cy.visit(Cypress.env('legacyUrl'));
      })
      .then(() => {
        return this.waitForBrowserLoadComplete();
      })
      .then(() => {
        return this.acceptCookiesIfPresent();
      })
      .then(() => {
        return this.clickSignInIfPresent();
      })
      .then(() => {
        return this.waitForBrowserLoadComplete();
      })
      .then(() => {
        return cy.get('body', { timeout: 30000 }).should('be.visible');
      });
  }

  clickSignInIfPresent() {
    return cy.get('body', { timeout: 30000 }).then(($body) => {
      const signInXpath = "//li[@class='main-nav__login']//a[contains(.,'Sign')]";

      if ($body.find("li.main-nav__login a").length > 0) {
        return cy.xpath(signInXpath, { timeout: 30000 })
          .should('be.visible')
          .click();
      }

      cy.log('Sign In link not present, probably already on login page');
      return cy.wrap(null);
    });
  }

  waitForBrowserLoadComplete() {
    cy.window({ timeout: 60000 }).should((win) => {
      expect(win.document.readyState).to.eq('complete');
    });

    cy.window({ timeout: 60000 }).should((win) => {
      if (win.jQuery) {
        expect(win.jQuery.active).to.eq(0);
      }
    });

    return cy.get('body', { timeout: 30000 }).should('be.visible');
  }

  acceptCookiesIfPresent() {
    cy.get('body', { timeout: 10000 }).then(($body) => {
      const selectors = [
        '#okBtn'];
      selectors.some((selector) => {
        const $el = $body.find(selector).filter(':visible').first();
        if ($el.length) {
          cy.wrap($el).click({ force: true });
          return true;
        }
        return false;
      });
    });
  }

  login(username = Cypress.env('login').username, password = Cypress.env('login').password) {
    if (!password) throw new Error('Legacy password is blank. Set CYPRESS_login.password or cypress.env.json env.login.password.');
    cy.get('body', { timeout: 30000 }).then(($body) => {
      const userSelector = ['#uname']
        .find((s) => $body.find(s).length);
      const passSelector = ['#pword']
        .find((s) => $body.find(s).length);
      expect(userSelector, 'username selector').to.exist;
      expect(passSelector, 'password selector').to.exist;
      cy.wrap(null).then(() => {
      cy.get(userSelector).first().clear({ force: true }).type(username, { log: false, force: true });
      }).then(() => {
      cy.wait(500)
      }).then(() => {
      cy.get(passSelector).first().clear({ force: true }).type(password, { log: false, force: true });
            cy.get('input.login-submit[value="Sign In"], input[value="Sign In"]', { timeout: 30000 })
        //.first()   .should('be.visible')
        .wait(500)
        .click({ force: true });
      }).then(() => {
        cy.get('#hypAccountSetting', { timeout: 60000 })
  .should('be.visible')
  .and('contain.text', 'Account Settings');
      })
    });
    this.acceptCookiesIfPresent();
    this.closeOptionalModals();
    return cy.get('body', { timeout: 60000 }).should('not.contain', 'Invalid');
  }

  closeOptionalModals() {
    cy.get('body', { timeout: 20000 }).then(($body) => {
      ['#aModalPasswordClose', '#btnCloseNewPassword', '.modalClose', 'button:contains("Close")', 'input[value="Close"]'].forEach((selector) => {
        const $el = $body.find(selector).filter(':visible').first();
        if ($el.length) cy.wrap($el).click({ force: true });
      });
    });
  }
}

export default new LegacyLoginPage();
