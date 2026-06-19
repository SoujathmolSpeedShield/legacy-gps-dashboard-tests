import legacyLoginPage from './LegacyLoginPage';

class LegacyNavigationPage {
  goToGpsDashboard() {
    const path = Cypress.env('gpsDashboardPath');
    return cy.visit(path).then(() => {
      cy.get('body', { timeout: 60000 }).should('have.class', 'DashboardGPSView');
      cy.get('#divMapContainer', { timeout: 60000 }).should('exist');
    });
  }

  goToGpsDashboardViaMenu() {

    return cy.wrap(null)
    .then(() => {
      cy.get('#hypGPS', { timeout: 60000 })
        .should('be.visible')
        .and('contain.text', 'GPS Dashboard')
        .scrollIntoView()
        .click({ force: true });
    })
    .then(() => {
      legacyLoginPage.waitForBrowserLoadComplete();
    })
    .then(() => {
      cy.location('pathname', { timeout: 60000 })
        .should('include', '/GPS/DashboardGPSView.aspx');

      cy.get('body', { timeout: 60000 })
        .should('have.class', 'DashboardGPSView');
    });
  }
}

export default new LegacyNavigationPage();
