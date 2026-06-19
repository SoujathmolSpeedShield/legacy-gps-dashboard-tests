const { defineConfig } = require('cypress');
const sqlTasks = require('./cypress/tasks/sqlTasks');

module.exports = defineConfig({
  e2e: {
    baseUrl: 'https://hystersf-portal.amu1.prd.ssthub.com/Login.aspx?style=hyster',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    fixturesFolder: 'cypress/fixtures',
    downloadsFolder: 'cypress/downloads',
    screenshotsFolder: 'cypress/screenshots',
    videosFolder: 'cypress/videos',
    defaultCommandTimeout: 15000,
    requestTimeout: 30000,
    responseTimeout: 60000,
    pageLoadTimeout: 120000,
    video: true,
    retries: { runMode: 1, openMode: 0 },
    chromeWebSecurity: false,
    experimentalMemoryManagement: true,
    reporter: 'cypress-mochawesome-reporter',
    reporterOptions: {
      reportDir: 'cypress/reports/json',
      overwrite: false,
      html: false,
      json: true,
      charts: true,
      embeddedScreenshots: true,
      inlineAssets: true,
      saveAllAttempts: false
    },
    setupNodeEvents(on, config) {
      require('cypress-mochawesome-reporter/plugin')(on);
      sqlTasks(on, config);
      return config;
    },
    env: {
      legacyUrl: 'https://staging.hystertracker.com/Login.aspx?ReturnUrl=%2f',
      gpsDashboardPath: '/Pages/DashboardGPS/DashboardGPSView.aspx',
      testTier6Name: 'LiftOne - rental',
      testProductId: '159265',
      db: {
        server: 'uss-amu1-sql01',
        database: 'NTPDatabase-New',
        user: 'soujaths',
        password: '',
        options: { encrypt: false, trustServerCertificate: true },
        requestTimeout: 60000
      },
      login: {
        username: 'enduser.admin@speedshield.com',
        password: ''
      },
      dateRange: {
        from: '',
        to: ''
      }
    }
  }
});
