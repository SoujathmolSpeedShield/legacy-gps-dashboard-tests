import loginPage from '../../pages/LegacyLoginPage';
import navigationPage from '../../pages/LegacyNavigationPage';
import gpsPage from '../../pages/GpsDashboardPage';

const login = Cypress.env('login');
const dateRange = Cypress.env('dateRange') || {};
const DEVICE_TYPES = ['FM1', 'VAM', 'VAMNCEA'];
const STATUS_SCENARIO_DEVICE_TYPES = ['FM1', 'VAM'];
const STATUS_SCENARIOS = [
  { key: 'available', label: 'Available' },
  { key: 'notAvailableTruckLastKnownStatus', label: 'Not Available - truckLastKnownStatus mapping' },
  { key: 'notAvailableDerivedStatus', label: 'Not Available - TruckDerivedStatus mapping' }
];

function defaultDateRange() {
  const now = new Date();
  //const to = now.toLocaleDateString('en-US');
  const to='02/14/2026';
  const fromDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  //const from = fromDate.toLocaleDateString('en-US');
  const from = '02/12/2026'
  return { from: dateRange.from || from, to: dateRange.to || to };
}



function safeFilePart(value) {
  return String(value || 'gps-dashboard-failure')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'gps-dashboard-failure';
}

function currentUrlOrBase() {
  return Cypress.config('baseUrl') || 'https://hystertracker.com/';
}

function statusScenarioFromTitle(title) {
  const scenario = STATUS_SCENARIOS.find((item) => title.includes(item.label));
  return scenario || null;
}

function deviceTypeFromTitle(title) {
  return [...DEVICE_TYPES].sort((a, b) => b.length - a.length).find((deviceType) => title.includes(deviceType)) || 'FM1';
}

function selectedDataForTitle(title, ctx) {
  const deviceType = deviceTypeFromTitle(title);
  const scenario = statusScenarioFromTitle(title);
  const baseData = ctx?.byDeviceType?.[deviceType];

  if (scenario && baseData?.statusScenarios?.[scenario.key] && !baseData.statusScenarios[scenario.key].missing) {
    return {
      deviceType,
      scenario,
      data: baseData.statusScenarios[scenario.key]
    };
  }

  return {
    deviceType,
    scenario,
    data: baseData
  };
}

function shortActual(errorMessage) {
  const clean = String(errorMessage || 'The Cypress test failed before an assertion message was available.')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.includes('Equipment header Serial Number')) {
    return 'Equipment tab header validation failed. UI header text was missing "Serial Number".';
  }

  if (clean.includes('Equipment header Asset ID')) {
    return 'Equipment tab header validation failed. UI header text was missing "Asset ID".';
  }

  if (clean.includes('Session header Department')) {
    return 'Session tab header validation failed because the script expected Department, but the current UI uses Tier6.';
  }

  if (clean.includes('Session header Tier6')) {
    return 'Session tab header validation failed. UI header text was missing "Tier6".';
  }

  if (clean.includes('Incident header Operator')) {
    return 'Incident tab header validation failed. UI header text was missing "Operator".';
  }

  if (clean.includes('No accessible') || clean.includes('No generated')) {
    return clean;
  }

  return clean;
}

function bugSummaryForFailure(title, errorMessage) {
  const clean = String(errorMessage || '');

  if (clean.includes('Equipment header Serial Number')) {
    return 'Bug_GPS Dashboard Equipment tab missing Serial Number column';
  }

  if (clean.includes('Equipment header Asset ID')) {
    return 'Bug_GPS Dashboard Equipment tab missing Asset ID column';
  }

  if (clean.includes('Session header Tier6') || clean.includes('Session header Department')) {
    return 'Bug_GPS Dashboard Session tab column validation failed';
  }

  if (clean.includes('Incident header Operator')) {
    return 'Bug_GPS Dashboard Incident tab missing Operator column';
  }

  if (clean.includes('No accessible') || clean.includes('No generated')) {
    return `Bug_GPS Dashboard missing DB test data for scenario - ${title}`;
  }

  if (title.includes('Fleet data table')) {
    return `Bug_GPS Dashboard Fleet table validation failed - ${title}`;
  }

  if (title.includes('Session')) {
    return `Bug_GPS Dashboard Session validation failed - ${title}`;
  }

  if (title.includes('Incident')) {
    return `Bug_GPS Dashboard Incident validation failed - ${title}`;
  }

  return `Bug_GPS Dashboard validation failed - ${title}`;
}

function stepsForFailure(title, ctx, range) {
  const selected = selectedDataForTitle(title, ctx);
  const data = selected.data || {};
  const deviceType = selected.deviceType;
  const scenario = selected.scenario;
  const equipment = data.primaryEquipment || ctx?.byDeviceType?.[deviceType]?.primaryEquipment || {};
  const tier6Name = data.tier6Name || ctx?.byDeviceType?.[deviceType]?.tier6Name || '<generated accessible Tier6>';
  const productId = equipment.idProduct || '<generated Product Id>';

  const steps = [
    `Login to Legacy portal (URL: ${currentUrlOrBase()}) with user ${login.username}.`,
    'Open the GPS Dashboard page from the menu.'
  ];

  if (title.includes('initial state')) {
    steps.push('Do not select any Tier6 or equipment.');
    steps.push('Validate GPS Dashboard tab names and accessible Tier6 list against DB.');
    steps.push('Open Equipment, Session, and Incident tabs and validate dependent grids are empty.');
    return steps;
  }

  if (title.includes('selects a Tier6')) {
    steps.push(`Open the Tier tab and search/select Tier6: ${tier6Name}.`);
    steps.push('Open the Equipment tab.');
    steps.push('Validate active accessible Equipment grid columns and DB expected equipment rows for the selected Tier6.');
    steps.push(`Unselect Tier6: ${tier6Name}.`);
    steps.push('Validate Equipment, Session, and Incident grids reset to empty.');
    return steps;
  }

  steps.push(`Open the Tier tab and select Tier6: ${tier6Name}.`);
  steps.push(`Set GPS Dashboard date range From=${range.from || '<from date>'}, To=${range.to || '<to date>'}.`);
  steps.push(`Open the Equipment tab and search/select Product Id: ${productId}.`);

  if (scenario) {
    steps.push(`Use generated ${deviceType} equipment for status scenario: ${scenario.label}.`);
  } else if (deviceType) {
    steps.push(`Use generated ${deviceType} equipment from DB-backed test data.`);
  }

  if (title.includes('Fleet data table')) {
    steps.push('Validate the fleet data table columns and values against DB expected values.');
  } else if (title.includes('Session icon')) {
    steps.push('Open the Session tab, select a DB expected session row, then click the session map icon.');
    steps.push('Validate session icon popup details against DB expected values.');
  } else if (title.includes('Incident icon')) {
    steps.push('Open the Incident tab, select a DB expected incident row, then click the incident map icon.');
    steps.push('Validate incident icon popup details against DB expected values.');
  } else if (title.includes('Session tab')) {
    steps.push('Open the Session tab and validate all expected session grid columns and rows against DB.');
  } else if (title.includes('Incident tab')) {
    steps.push('Open the Incident tab and validate all expected incident grid columns and rows against DB.');
  } else if (title.includes('equipment map location')) {
    steps.push('Validate selected equipment map location icon and popup values against DB.');
  } else if (title.includes('Over Speed') || title.includes('Max Steer')) {
    steps.push('Open Over Speed and Max Steer tabs and validate availability.');
  } else if (title.includes('multiple equipments')) {
    steps.push('Select a second generated equipment from the same Tier6.');
    steps.push('Validate multiple fleet table rows, map markers, and downloaded CSV values.');
  } else if (title.includes('hides filter panels')) {
    steps.push('Select multiple equipment records and click the map area.');
    steps.push('Validate GPS filter panels are hidden.');
  }

  return steps;
}

function expectedForFailure(title) {
  if (title.includes('selects a Tier6')) {
    return 'After selecting an accessible Tier6, the Equipment grid should display active accessible equipment with expected columns Product Id, Name, Serial Number, Asset ID, Tier6, Make, and Model, and row values should match DB including Asset ID when present. After unselecting the Tier6, dependent Equipment, Session, and Incident grids should reset to empty.';
  }

  if (title.includes('initial state')) {
    return 'GPS Dashboard should show all expected tabs. Accessible Tier6 values should match DB. Without Tier6/equipment selection, Equipment, Session, Incident, fleet table, and map markers should be empty.';
  }

  if (title.includes('Fleet data table')) {
    return 'Fleet table should display Product Id, Name, Serial Number, Status, Last Driven By, Log In, Duration, and Fuel level matching DB expected values for the selected equipment/status scenario.';
  }

  if (title.includes('Session icon')) {
    return 'Session map icon should be displayed for the selected session and popup details should match DB expected session/GPS/operator/status details.';
  }

  if (title.includes('Incident icon')) {
    return 'Incident map icon should be displayed for the selected impact event and popup details should match DB expected impact/GPS/operator/status details.';
  }

  if (title.includes('Session tab')) {
    return 'Session tab should display Product Id, Name, Operator, Tier6, Start Date, and End Date columns and all expected DB session rows for the selected date range.';
  }

  if (title.includes('Incident tab')) {
    return 'Incident tab should display Product Id, Name, Operator, Tier6, and Date columns and all expected DB impact rows excluding event type 21.';
  }

  if (title.includes('equipment map location')) {
    return 'Selected equipment location marker should be visible on the map and popup details should match EqStatus/GPS DB values.';
  }

  return 'GPS Dashboard should match the DB-backed expected values for this automated validation scenario.';
}

function buildJiraBugReport({ title, errorMessage, ctx, range }) {
  const steps = stepsForFailure(title, ctx, range);
  const formattedSteps = steps.map((step, index) => `${index + 1}. ${step}`).join('\n');
  const expected = expectedForFailure(title);
  const actual = shortActual(errorMessage);

  return `${bugSummaryForFailure(title, errorMessage)}\nDescription:\nSteps to reproduce:\n${formattedSteps}\n\nExpected:\n${expected}\n\nActual:\n${actual}`;
}

function target(ctx, deviceType) {
  const data = ctx.byDeviceType && ctx.byDeviceType[deviceType];
  expect(data, `${deviceType} generated GPS data`).to.exist;

  if (data.missing) {
    throw new Error(data.missingReason || `No generated GPS data for ${deviceType}`);
  }

  expect(data.primaryEquipment, `${deviceType} primary equipment`).to.exist;
  return data;
}

function statusScenarioTarget(ctx, deviceType, scenarioKey) {
  const deviceData = target(ctx, deviceType);
  const scenario = deviceData.statusScenarios && deviceData.statusScenarios[scenarioKey];
  expect(scenario, `${deviceType} ${scenarioKey} status scenario data`).to.exist;

  if (scenario.missing) {
    throw new Error(scenario.missingReason || `No generated status scenario data for ${deviceType} ${scenarioKey}`);
  }

  expect(scenario.primaryEquipment, `${deviceType} ${scenarioKey} primary equipment`).to.exist;
  expect(scenario.primaryEquipment.idEquipment, `${deviceType} ${scenarioKey} idEquipment`).to.exist;
  expect(scenario.primaryEquipment.idProduct, `${deviceType} ${scenarioKey} idProduct`).to.exist;

  const equipment = scenario.primaryEquipment;
  if (scenarioKey === 'available') {
    expect(equipment.fkidTruckDerivedStatus, `${deviceType} Available fkidTruckDerivedStatus`).to.be.null;
    expect(equipment.status, `${deviceType} Available final UI status`).to.eq('Available');
  } else if (scenarioKey === 'notAvailableTruckLastKnownStatus') {
    expect(equipment.fkidTruckDerivedStatus, `${deviceType} raw not-available fkidTruckDerivedStatus`).to.be.null;
    expect(equipment.status, `${deviceType} raw not-available final UI status`).to.not.eq('Available');
  } else if (scenarioKey === 'notAvailableDerivedStatus') {
    expect(equipment.fkidTruckDerivedStatus, `${deviceType} derived not-available fkidTruckDerivedStatus`).to.not.be.null;
    expect(equipment.status, `${deviceType} derived not-available final UI status`).to.not.eq('Available');
  }

  return scenario;
}

function openDashboardForEquipment(data, range) {
  const equipment = data.primaryEquipment;
  return cy.orderedSteps(
    () => gpsPage.selectTierByName(data.tier6Name),
    () => gpsPage.setDateRange(range.from, range.to),
    () => gpsPage.searchAndSelectEquipment(equipment.idProduct)
  );
}

describe('Legacy Portal - GPS Dashboard DB-backed validation', () => {
  let ctx;
  const range = defaultDateRange();

  before(function () {
    return cy.task('generateGpsDashboardTestData', {
      email: login.username,
      preferredTier6Name: Cypress.env('testTier6Name'),
      preferredProductId: Cypress.env('testProductId'),
      from: range.from,
      to: range.to
    }).then((data) => {
      const missingMessages = [];

      DEVICE_TYPES.forEach((deviceType) => {
        const deviceData = data.byDeviceType && data.byDeviceType[deviceType];
        if (!deviceData || deviceData.missing) {
          missingMessages.push(deviceData?.missingReason || `No generated GPS data for ${deviceType}`);
        }
      });

      STATUS_SCENARIO_DEVICE_TYPES.forEach((deviceType) => {
        STATUS_SCENARIOS.forEach((scenario) => {
          const scenarioData = data.byDeviceType?.[deviceType]?.statusScenarios?.[scenario.key];
          if (!scenarioData || scenarioData.missing) {
            missingMessages.push(scenarioData?.missingReason || `No generated status scenario data for ${deviceType} ${scenario.label}`);
          }
        });
      });

      if (missingMessages.length) {
        cy.log(`GPS Dashboard data gaps: ${missingMessages.join(' | ')}`);
      }

      ctx = data;
      return cy.writeFile('cypress/fixtures/generated-gps-dashboard-data.json', data);
    });
  });

  beforeEach(() => {
    cy.orderedSteps(
      () => loginPage.visit(),
      () => loginPage.login(login.username, login.password),
      () => navigationPage.goToGpsDashboardViaMenu(),
      () => gpsPage.waitUntilLoaded()
    );
  });


  afterEach(function () {
    if (this.currentTest?.state !== 'failed') return;

    const errorMessage = this.currentTest.err?.message || this.currentTest.err?.stack || 'Cypress test failed.';
    const report = buildJiraBugReport({
      title: this.currentTest.title,
      errorMessage,
      ctx,
      range
    });

    // Keep this exact block easy to copy from the Cypress command log / browser console.
    // A copy is also written to cypress/jira-bug-report-latest.txt.
    // eslint-disable-next-line no-console
    console.log(`\n===== COPY BELOW FOR JIRA BUG =====\n${report}\n===== COPY ABOVE FOR JIRA BUG =====\n`);

    cy.log('===== COPY BELOW FOR JIRA BUG =====');
    report.split('\n').forEach((line) => cy.log(line || ' '));
    cy.log('===== COPY ABOVE FOR JIRA BUG =====');

    const fileName = `cypress/jira-bug-report-${safeFilePart(this.currentTest.title)}.txt`;
    cy.writeFile('cypress/jira-bug-report-latest.txt', report);
    cy.writeFile(fileName, report);
  });

  it('validates dashboard initial state, tab names, accessible tier list, and empty dependent grids when no Tier6/equipment is selected', () => {
    cy.orderedSteps(
      () => gpsPage.assertTabNames(),
      () => cy.task('getAccessibleTier6', { email: login.username }).then((tiers) => {
        gpsPage.assertAccessibleTierListMatchesDb(tiers);
      }),
      () => gpsPage.clearSearch('Tier'),
      () => gpsPage.openTab('Equipment'),
      () => gpsPage.assertRowsEmpty('Equipment'),
      () => gpsPage.openTab('Session'),
      () => gpsPage.assertRowsEmpty('Session'),
      () => gpsPage.openTab('Incident'),
      () => gpsPage.assertRowsEmpty('Incident'),
      () => gpsPage.assertNoFleetTableData()
    );
  });

  it('selects a Tier6, validates active accessible equipment, unselects Tier6, and confirms dependent grids reset', () => {
    const data = target(ctx, 'FM1');

    cy.orderedSteps(
      () => gpsPage.selectTierByName(data.tier6Name),
      () => cy.task('getActiveEquipmentByTier6', { email: login.username, tier6Name: data.tier6Name }).then((equipmentRows) => {
        expect(equipmentRows.length, 'active equipment in selected Tier6').to.be.greaterThan(0);
        gpsPage.assertEquipmentRowsBelongToTier(equipmentRows, data.tier6Name);
      }),
      () => gpsPage.unselectTierByName(data.tier6Name),
      () => gpsPage.openTab('Equipment'),
      () => gpsPage.assertRowsEmpty('Equipment'),
      () => gpsPage.openTab('Session'),
      () => gpsPage.assertRowsEmpty('Session'),
      () => gpsPage.openTab('Incident'),
      () => gpsPage.assertRowsEmpty('Incident')
    );
  });

  DEVICE_TYPES.forEach((deviceType) => {
    it(`validates Session tab columns and all DB expected session rows for ${deviceType}`, () => {
      const data = target(ctx, deviceType);
      const equipment = data.primaryEquipment;
      const equipmentIds = [equipment.idEquipment];

      cy.orderedSteps(
        () => openDashboardForEquipment(data, range),
        () => cy.task('getSessionRows', { equipmentIds, from: range.from, to: range.to }).then((rows) => {
          expect(rows.length, `${deviceType} session rows`).to.be.greaterThan(0);
          gpsPage.assertSessionRowsMatchDb(rows);
        })
      );
    });

    it(`validates Incident tab columns and all DB expected impact rows for ${deviceType}, excluding event type 21`, () => {
      const data = target(ctx, deviceType);
      const equipment = data.primaryEquipment;
      const equipmentIds = [equipment.idEquipment];

      cy.orderedSteps(
        () => openDashboardForEquipment(data, range),
        () => cy.task('getIncidentRows', { equipmentIds, from: range.from, to: range.to }).then((rows) => {
          expect(rows.length, `${deviceType} impact rows where fkidEventType <> 21`).to.be.greaterThan(0);
          rows.forEach((row) => expect(Number(row.fkidEventType), 'fkidEventType').to.not.eq(21));
          gpsPage.assertIncidentRowsMatchDb(rows);
        })
      );
    });

    it(`validates Fleet data table columns against DB for selected ${deviceType} equipment`, () => {
      const data = target(ctx, deviceType);
      const equipment = data.primaryEquipment;
      const equipmentIds = [equipment.idEquipment];

      cy.orderedSteps(
        () => openDashboardForEquipment(data, range),
        () => cy.task('getFleetTableRows', { equipmentIds }).then((fleetRows) => {
          expect(fleetRows.length, `${deviceType} fleet DB rows`).to.eq(1);
          gpsPage.assertFleetTableMatchesDb(fleetRows);
        })
      );
    });

    it(`validates equipment map location icon is displayed and popup matches EqStatus/GPS DB data for ${deviceType}`, () => {
      const data = target(ctx, deviceType);
      const equipment = data.primaryEquipment;
      const equipmentIds = [equipment.idEquipment];

      cy.orderedSteps(
        () => openDashboardForEquipment(data, range),
        () => cy.task('getGpsLocationDetails', { equipmentIds }).then((locations) => {
          expect(locations.length, `${deviceType} location DB rows`).to.eq(1);
          gpsPage.assertEquipmentLocationIconDisplayed(locations[0]);
        })
      );
    });

    it(`selects an Incident row and validates impact location icon and popup details against DB for ${deviceType}`, () => {
      const data = target(ctx, deviceType);
      const equipment = data.primaryEquipment;
      const equipmentIds = [equipment.idEquipment];

      cy.orderedSteps(
        () => openDashboardForEquipment(data, range),
        () => cy.task('getIncidentRows', { equipmentIds, from: range.from, to: range.to }).then((rows) => {
          expect(rows.length, `${deviceType} valid impact rows with matching GPSPositionEvent`).to.be.greaterThan(0);
          const impact = rows[0];
          expect(Number(impact.fkidEventType), 'impact event type is not 21').to.not.eq(21);
          expect(Number(impact.gpsPositionID), 'impact gpsPositionID').to.be.at.least(0);
          return cy.task('getImpactLocationDetails', { impactEventId: impact.idImpactEvent }).then((details) => {
            expect(details, 'impact location details from DB').to.exist;
            gpsPage.clickIncidentRowAndAssertImpactPopup(impact, details);
          });
        })
      );
    });

    it(`selects a Session row and validates session location icon and popup details against DB for ${deviceType}`, () => {
      const data = target(ctx, deviceType);
      const equipment = data.primaryEquipment;
      const equipmentIds = [equipment.idEquipment];

      cy.orderedSteps(
        () => openDashboardForEquipment(data, range),
        () => cy.task('getSessionRows', { equipmentIds, from: range.from, to: range.to }).then((rows) => {
          expect(rows.length, `${deviceType} valid session rows`).to.be.greaterThan(0);
          const session = rows[0];
          return cy.task('getSessionLocationDetails', { sessionEventId: session.idSessionEvent }).then((details) => {
            expect(details, 'latest GPSPositionEvent details for session').to.exist;
            gpsPage.clickSessionRowAndAssertSessionPopup(session, details);
          });
        })
      );
    });
  });

  STATUS_SCENARIO_DEVICE_TYPES.forEach((deviceType) => {
    STATUS_SCENARIOS.forEach((scenario) => {
      it(`validates Fleet data table for ${deviceType} equipment with ${scenario.label} status`, () => {
        const data = statusScenarioTarget(ctx, deviceType, scenario.key);
        const equipment = data.primaryEquipment;
        const equipmentIds = [equipment.idEquipment];

        cy.orderedSteps(
          () => openDashboardForEquipment(data, range),
          () => cy.task('getFleetTableRows', { equipmentIds }).then((fleetRows) => {
            expect(fleetRows.length, `${deviceType} ${scenario.label} fleet DB rows`).to.eq(1);
            gpsPage.assertFleetTableMatchesDb(fleetRows);
          })
        );
      });

      it(`validates Session icon details for ${deviceType} equipment with ${scenario.label} status`, () => {
        const data = statusScenarioTarget(ctx, deviceType, scenario.key);
        const equipment = data.primaryEquipment;
        const equipmentIds = [equipment.idEquipment];

        cy.orderedSteps(
          () => openDashboardForEquipment(data, range),
          () => cy.task('getSessionRows', { equipmentIds, from: range.from, to: range.to }).then((rows) => {
            expect(rows.length, `${deviceType} ${scenario.label} valid session rows`).to.be.greaterThan(0);
            const session = rows[0];
            return cy.task('getSessionLocationDetails', { sessionEventId: session.idSessionEvent }).then((details) => {
              expect(details, `${deviceType} ${scenario.label} latest GPSPositionEvent details for session`).to.exist;
              gpsPage.clickSessionRowAndAssertSessionPopup(session, details);
            });
          })
        );
      });

      it(`validates Incident icon details for ${deviceType} equipment with ${scenario.label} status`, () => {
        const data = statusScenarioTarget(ctx, deviceType, scenario.key);
        const equipment = data.primaryEquipment;
        const equipmentIds = [equipment.idEquipment];

        cy.orderedSteps(
          () => openDashboardForEquipment(data, range),
          () => cy.task('getIncidentRows', { equipmentIds, from: range.from, to: range.to }).then((rows) => {
            expect(rows.length, `${deviceType} ${scenario.label} valid impact rows with matching GPSPositionEvent`).to.be.greaterThan(0);
            const impact = rows[0];
            expect(Number(impact.fkidEventType), `${deviceType} ${scenario.label} impact event type is not 21`).to.not.eq(21);
            expect(Number(impact.gpsPositionID), `${deviceType} ${scenario.label} impact gpsPositionID`).to.be.at.least(0);
            return cy.task('getImpactLocationDetails', { impactEventId: impact.idImpactEvent }).then((details) => {
              expect(details, `${deviceType} ${scenario.label} impact location details from DB`).to.exist;
              gpsPage.clickIncidentRowAndAssertImpactPopup(impact, details);
            });
          })
        );
      });
    });
  });

  it('validates Over Speed and Max Steer tab availability after selecting equipment', () => {
    const data = target(ctx, 'FM1');

    cy.orderedSteps(
      () => openDashboardForEquipment(data, range),
      () => gpsPage.openTab('Over Speed'),
      () => gpsPage.openTab('Max Steer')
    );
  });

  it('selects multiple equipments from the same Tier6 and validates multiple map icons and multiple selected products in fleet table', () => {
    const data = target(ctx, 'FM1');
    const primary = data.primaryEquipment;
    const secondary = data.secondaryEquipment || data.allCandidates.find((x) => x.idEquipment !== primary.idEquipment && x.tier6Name === data.tier6Name);

    expect(secondary, 'second equipment from same Tier6 for multiple equipment scenario').to.exist;

    const equipmentIds = [primary.idEquipment, secondary.idEquipment];
    const productRows = [primary, secondary];

    cy.orderedSteps(
      () => gpsPage.selectTierByName(data.tier6Name),
      () => gpsPage.setDateRange(range.from, range.to),
      () => {
        cy.log(`Selected primary equipment: ${JSON.stringify(primary)}`);
        expect(primary, 'primary equipment').to.exist;
        expect(primary.idProduct, 'primary idProduct').to.exist;
        expect(primary.idEquipment, 'primary idEquipment').to.exist;
      },
      () => gpsPage.searchAndSelectEquipment(primary.idProduct),
      () => gpsPage.searchAndSelectEquipment(secondary.idProduct),
      () => cy.task('getFleetTableRows', { equipmentIds }).then((fleetRows) => {
        expect(fleetRows.length, 'multi-equipment fleet DB rows').to.be.greaterThan(1);
        gpsPage.assertFleetTableMatchesDb(fleetRows);
      }),
      () => gpsPage.assertMapMarkerCountAtLeast(2),
      () => cy.task('getGpsLocationDetails', { equipmentIds }).then((locations) => {
        expect(locations.length, 'multi-equipment location rows').to.be.greaterThan(1);
      }),
      () => gpsPage.downloadFleetCsvAndValidate(productRows)
    );
  });

  it('hides filter panels by clicking the map area after multiple equipment selection', () => {
    const data = target(ctx, 'FM1');
    const primary = data.primaryEquipment;
    const secondary = data.secondaryEquipment || data.allCandidates.find((x) => x.idEquipment !== primary.idEquipment && x.tier6Name === data.tier6Name);

    expect(secondary, 'second equipment from same Tier6 for hidden panel scenario').to.exist;

    cy.orderedSteps(
      () => gpsPage.selectTierByName(data.tier6Name),
      () => gpsPage.searchAndSelectEquipment(primary.idProduct),
      () => gpsPage.searchAndSelectEquipment(secondary.idProduct),
      () => gpsPage.hidePopupPanelsByClickingMap(),
      () => gpsPage.assertFilterPanelsHidden()
    );
  });
});
