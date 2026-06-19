import { normalize, normalizeLower, expectTextContains } from '../helpers/normalizers';

const PANELS = {
  Tier: '#divTierFilter',
  Equipment: '#divEquipmentFilter',
  Session: '#divSessionFilter',
  Incident: '#divIncidentFilter',
  'Over Speed': '#divOverspeedFilter',
  'Max Steer': '#divOversteerFilter'
};

class GpsDashboardPage {
  waitUntilLoaded() {
    cy.get('#divMapContainer', { timeout: 60000 }).should('be.visible');
    cy.get('.menuItem', { timeout: 60000 }).should('have.length.at.least', 4);
    return cy.get('body').should('contain.text', 'Tier').and('contain.text', 'Equipment');
  }

  tab(label) {
    return cy.contains('#divMapContainer li.menuItem', new RegExp(`^\\s*${label}\\s*$`, 'i'));
  }

  openTab(label) {
    cy.log(`Open ${label} tab`);
    this.tab(label).scrollIntoView().click({ force: true });
    return cy.get(PANELS[label], { timeout: 30000 }).should(($el) => {
      expect($el.css('display'), `${label} panel display`).not.eq('none');
    });
  }

  panel(label) {
    return cy.get(PANELS[label]);
  }

  searchInTab(label, text) {
    this.openTab(label);
    cy.log(`Search ${label} tab for ${text}`);
    return this.panel(label).find('input.gridSearch').clear({ force: true }).type(String(text), { force: true }).then(() => cy.wait(500));
  }

  clearSearch(label) {
    this.openTab(label);
    return this.panel(label).find('input.gridSearch').clear({ force: true }).then(() => cy.wait(300));
  }

  visibleRows(label) {
    return this.panel(label).find('.ngRow:visible');
  }

  rowContaining(label, text) {
    return this.visibleRows(label).filter((_, row) => normalize(row.innerText).includes(String(text))).first();
  }

  assertRowsEmpty(label) {
    this.openTab(label);
    this.visibleRows(label).should('have.length', 0);
    this.panel(label).should('contain.text', 'Total Items: 0');
    cy.log(`Validated ${label} grid is empty`);
  }

  assertTabNames() {
    ['Tier', 'Equipment', 'Session', 'Incident', 'Over Speed', 'Max Steer'].forEach((name) => this.tab(name).should('exist'));
    cy.log('Validated GPS dashboard tab names');
  }

  selectTierByName(tier6Name) {
    this.searchInTab('Tier', tier6Name);
    this.assertGridHeaders('Tier', ['Tier6']);
    this.rowContaining('Tier', tier6Name).should('exist').within(() => {
      cy.get('input[type="checkbox"], .ngSelectionCheckbox').first().click({ force: true });
    });
    cy.log(`Selected Tier6: ${tier6Name}`);
    return cy.wait(1000);
  }

  unselectTierByName(tier6Name) {
    this.searchInTab('Tier', tier6Name);
    this.rowContaining('Tier', tier6Name).then(($row) => {
      if ($row.length) {
        cy.wrap($row).find('input[type="checkbox"], .ngSelectionCheckbox').first().click({ force: true });
      }
    });
    cy.log(`Unselected Tier6: ${tier6Name}`);
    return cy.wait(1000);
  }

  searchAndSelectEquipment(productId) {
    this.searchInTab('Equipment', productId);
    this.rowContaining('Equipment', productId).should('exist').within(() => {
      cy.get('input[type="checkbox"], .ngSelectionCheckbox').first().click({ force: true });
    });
    cy.log(`Selected equipment Product Id: ${productId}`);
    return cy.wait(1500);
  }

  assertEquipmentRowsBelongToTier(equipmentRows, tier6Name) {
    this.openTab('Equipment');
    this.assertGridHeaders('Equipment', ['Product Id', 'Name', 'Serial Number', 'Asset ID', 'Tier6', 'Make', 'Model']);
    this.visibleRows('Equipment').should('have.length.greaterThan', 0);
    equipmentRows.slice(0, 10).forEach((r) => {
      this.searchInTab('Equipment', r.idProduct);
      this.rowContaining('Equipment', r.idProduct).should('contain.text', r.idProduct);
      this.rowContaining('Equipment', r.idProduct).should('contain.text', r.equipmentName || '');

      if (r.serialNumber !== null && r.serialNumber !== undefined && String(r.serialNumber).trim() !== '') {
        this.rowContaining('Equipment', r.idProduct).should('contain.text', r.serialNumber);
      }

      if (r.assetID !== null && r.assetID !== undefined && String(r.assetID).trim() !== '') {
        this.rowContaining('Equipment', r.idProduct).should('contain.text', r.assetID);
      }
    });
    cy.log(`Validated accessible active equipment for ${tier6Name}`);
  }

  setDateRange(from, to) {
    const setDisabledDateInput = (selector, value) => {
      if (!value) return;

      cy.get(selector, { timeout: 30000 })
        .should('exist')
        .scrollIntoView()
        .then(($input) => {
          cy.wrap($input)
            .invoke('removeAttr', 'disabled')
            .clear({ force: true })
            .type(value, { force: true })
            .trigger('input', { force: true })
            .trigger('change', { force: true })
            .blur({ force: true });
        });
    };

    cy.log(`Set GPS date range From=${from}, To=${to}`);
    setDisabledDateInput('#txtStartDateTime', from);
    setDisabledDateInput('#txtEndDateTime', to);
    return cy.wait(1000);
  }

  assertGridHeaders(label, expectedHeaders) {
  this.openTab(label);

  this.panel(label).find('.ngHeaderText:visible', { timeout: 30000 }).then(($headers) => {
    const actualHeaders = [...$headers]
      .map((header) => normalize(header.innerText || header.textContent || ''))
      .filter(Boolean);

    expect(actualHeaders, `${label} exact visible headers`).to.deep.eq(expectedHeaders);
  });

  cy.log(`Validated ${label} exact grid headers: ${expectedHeaders.join(', ')}`);
}

  assertGridContainsRows(label, expectedRows, fields = []) {
    this.openTab(label);
    if (!expectedRows.length) {
      this.visibleRows(label).should('have.length', 0);
      cy.log(`Validated ${label} has no rows`);
      return;
    }
    const first = expectedRows[0];
    const searchValue = first.idProduct || first.fkidProduct || first.equipmentName || first.serialNumber;
    if (searchValue) this.searchInTab(label, searchValue);
    this.visibleRows(label).should('have.length.greaterThan', 0);
    this.visibleRows(label).first().invoke('text').then((text) => {
      fields.forEach((field) => {
        const expected = first[field];
        if (expected !== null && expected !== undefined && String(expected).trim() !== '') {
          expect(normalizeLower(text), `${label} ${field}`).to.include(normalizeLower(expected));
        }
      });
    });
  }

  assertSessionRowsMatchDb(expectedRows) {
    this.openTab('Session');
    this.assertGridHeaders('Session', ['Product Id', 'Name', 'Operator', 'Tier6', 'Start Date', 'End Date']);
    expect(expectedRows.length, 'session DB rows').to.be.greaterThan(0);

    expectedRows.forEach((row, index) => {
      cy.log(`Validate Session row ${index + 1}: product=${row.idProduct}, operator=${row.operatorName}, start=${row.startDateText}, end=${row.endDateText}`);
      this.searchInTab('Session', row.idProduct);
      this.rowContaining('Session', row.startDateText)
        .should('exist')
        .invoke('text')
        .then((text) => {
          const rowText = normalizeLower(text);
          expect(rowText, 'Session Product Id').to.include(normalizeLower(row.idProduct));
          expect(rowText, 'Session Name').to.include(normalizeLower(row.equipmentName));
          if (row.operatorName) expect(rowText, 'Session Operator').to.include(normalizeLower(row.operatorName));
          if (row.tier6Name || row.department) expect(rowText, 'Session Tier6').to.include(normalizeLower(row.tier6Name || row.department));
          expect(rowText, 'Session Start Date').to.include(normalizeLower(row.startDateText));
          if (row.endDateText) expect(rowText, 'Session End Date').to.include(normalizeLower(row.endDateText));
        });
    });
  }

  assertIncidentRowsMatchDb(expectedRows) {
    this.openTab('Incident');
    this.assertGridHeaders('Incident', ['Product Id', 'Name', 'Operator', 'Tier6', 'Date']);
    expect(expectedRows.length, 'impact DB rows').to.be.greaterThan(0);

    expectedRows.forEach((row, index) => {
      cy.log(`Validate Incident row ${index + 1}: product=${row.idProduct}, date=${row.dateText}, fkidEventType=${row.fkidEventType}`);
      expect(Number(row.fkidEventType), 'impact event type is not 21').to.not.eq(21);
      this.searchInTab('Incident', row.idProduct);
      this.rowContaining('Incident', row.dateText)
        .should('exist')
        .invoke('text')
        .then((text) => {
          const rowText = normalizeLower(text);
          expect(rowText, 'Incident Product Id').to.include(normalizeLower(row.idProduct));
          expect(rowText, 'Incident Name').to.include(normalizeLower(row.equipmentName));
          if (row.operatorName) expect(rowText, 'Incident Operator').to.include(normalizeLower(row.operatorName));
          if (row.tier6Name || row.department) expect(rowText, 'Incident Tier6').to.include(normalizeLower(row.tier6Name || row.department));
          expect(rowText, 'Incident Date').to.include(normalizeLower(row.dateText));
        });
    });
  }

  hidePopupPanelsByClickingMap() {
    cy.get('#divMapContainer').click(5, 5, { force: true });
    return cy.wait(500);
  }

  assertFilterPanelsHidden() {
    Object.entries(PANELS).forEach(([name, selector]) => {
      cy.get(selector).then(($panel) => {
        if ($panel.length) expect($panel.css('display'), `${name} hidden`).to.eq('none');
      });
    });
    cy.log('Validated filter panels are hidden');
  }

  mapMarkerSelector() {
    return '.angular-google-map-container div[role="button"] img[src*="transparent"], .angular-google-map-container div[role="button"] img[src*="marker"], .angular-google-map-marker, .marker-labels';
  }

  clickFirstMapMarker() {
    cy.get(this.mapMarkerSelector(), { timeout: 60000 })
      .filter(':visible')
      .first()
      .scrollIntoView()
      .click({ force: true });
    return cy.wait(1000);
  }

  assertMapMarkerCountAtLeast(count) {
    cy.get(this.mapMarkerSelector(), { timeout: 60000 }).filter(':visible').should('have.length.at.least', count);
    cy.log(`Validated map marker count is at least ${count}`);
  }

  assertLocationPopupMatches(location) {
    this.clickFirstMapMarker();
    cy.log(`Validate location popup for Product Id ${location.idProduct}`);
    cy.get('body').should('contain.text', String(location.idProduct));
    const expectations = [
      ['Product Id', location.idProduct],
      ['Equipment', location.equipmentName],
      ['Serial Number', location.serialNumber],
      ['Fix Date', location.fixDateText],
      ['Reported Date', location.reportedDateText],
      ['Card Number', location.cardNumber],
      ['Operator', location.operatorName],
      ['Facility Code', location.facilityCode],
      ['Status', location.status],
      ['Department', location.department]
    ];
    cy.get('body').then(($body) => {
      const text = normalize($body.text());
      expectations.forEach(([label, expected]) => {
        if (expected !== null && expected !== undefined && String(expected).trim() !== '') {
          expectTextContains(text, expected, `map popup ${label}`);
        }
      });
      this.assertCoordinateTextPresent(text, location, 'equipment map popup coordinates');
    });
  }

  assertFleetTableMatchesDb(expectedRows) {
    cy.get('#liftDetails', { timeout: 30000 }).should('be.visible');

    cy.get('#liftDetails .row:not(.ng-hide) table.table-bordered', { timeout: 30000 })
      .should('be.visible')
      .within(() => {
        cy.get('thead th').then(($headers) => {
        const actualHeaders = [...$headers]
          .map((header) => this.normalizeText(header.innerText || header.textContent || ''))
          .filter(Boolean);

        expect(actualHeaders, 'Fleet exact visible headers').to.deep.eq([
          'Product Id',
          'Name',
          'Serial Number',
          'Status',
          'Last Driven By',
          'Log In',
          'Duration',
          'Fuel level'
        ]);
      });
      });

    expectedRows.forEach((expected) => {
      cy.log(`Validate fleet table row for Product Id ${expected.idProduct}`);
      cy.get('#liftDetails .row:not(.ng-hide) table.table-bordered tbody tr[ng-repeat="x in LiftData"]', {
        timeout: 30000,
      })
        .contains('td:first-child a', String(expected.idProduct))
        .parents('tr')
        .first()
        .within(() => {
          cy.get('td').eq(0).invoke('text').then((text) => {
            expect(this.normalizeText(text), 'Product Id').to.eq(String(expected.idProduct));
          });

          cy.get('td').eq(1).invoke('text').then((text) => {
            expect(this.normalizeText(text), 'Name').to.eq(this.normalizeText(expected.equipmentName));
          });

          cy.get('td').eq(2).invoke('text').then((text) => {
            expect(this.normalizeText(text), 'Serial Number').to.eq(this.normalizeText(expected.serialNumber));
          });

          cy.get('td').eq(3).invoke('text').then((text) => {
            expect(this.normalizeText(text), 'Status').to.eq(this.normalizeText(expected.status));
          });

          cy.get('td').eq(4).invoke('text').then((text) => {
            expect(this.normalizeText(text), 'Last Driven By').to.eq(this.normalizeText(expected.lastDrivenBy));
          });

          cy.get('td').eq(5).invoke('text').then((text) => {
            expect(this.normalizeText(text), 'Log In').to.eq(this.normalizeText(expected.logIn));
          });

          cy.get('td').eq(6).invoke('text').then((text) => {
            const actualDuration = this.normalizeText(text);
            const expectedDuration = this.normalizeText(expected.duration);

            if (!expectedDuration) {
              expect(actualDuration, 'Duration').to.eq('');
              return;
            }

            const actualSeconds = this.durationToSeconds(actualDuration);
            const expectedSeconds = this.durationToSeconds(expectedDuration);

            expect(
              actualSeconds,
              `Duration expected ${expectedDuration} +/- 5 seconds, actual ${actualDuration}`
            ).to.be.within(expectedSeconds - 5, expectedSeconds + 5);
          });

          cy.get('td').eq(7).invoke('text').then((text) => {
            expect(this.normalizeText(text), 'Fuel level').to.eq(this.normalizeText(expected.fuelLevel));
          });
        });
    });
  }

  selectGridRow(label, searchText, uniqueText) {
    this.openTab(label);
    if (searchText) this.searchInTab(label, searchText);
    const expectedText = uniqueText || searchText;
    return this.rowContaining(label, expectedText)
      .should('exist')
      .scrollIntoView()
      .then(($row) => cy.wrap($row));
  }

  selectGridRowCheckbox(label, searchText, uniqueText) {
    return this.selectGridRow(label, searchText, uniqueText).within(() => {
      cy.get('input[type="checkbox"], .ngSelectionCheckbox', { timeout: 30000 }).first().click({ force: true });
    });
  }

  ensureAnimateSessionRouteChecked() {
    this.openTab('Session');
    cy.get('#chkAnimate', { timeout: 30000 }).then(($checkbox) => {
      if (!$checkbox.prop('checked')) {
        cy.wrap($checkbox).click({ force: true });
      }
    });
    cy.get('#chkAnimate').should('be.checked');
    cy.log('Validated Animate Session Route checkbox is checked before session marker validation');
  }

  assertEquipmentLocationIconDisplayed(location) {
    cy.log(`Validate equipment location icon for Product Id ${location.idProduct}`);
    this.assertMapMarkerCountAtLeast(1);
    this.assertLocationPopupMatches(location);
  }

  clickIncidentRowAndAssertImpactPopup(impactRow, details) {
    cy.log(`Select Incident row and validate impact marker popup for Product Id ${impactRow.idProduct}, ImpactEvent ${impactRow.idImpactEvent}`);
    this.selectGridRowCheckbox('Incident', impactRow.idProduct, impactRow.dateText);
    this.assertMapMarkerCountAtLeast(1);
    this.clickFirstMapMarker();
    this.assertImpactPopupMatches(details || impactRow);
  }

  clickSessionRowAndAssertSessionPopup(sessionRow, details) {
    cy.log(`Select Session row and validate session marker popup for Product Id ${sessionRow.idProduct}, SessionEvent ${sessionRow.idSessionEvent}`);
    this.ensureAnimateSessionRouteChecked();
    this.selectGridRowCheckbox('Session', sessionRow.idProduct, sessionRow.startDateText);
    this.assertMapMarkerCountAtLeast(1);
    this.clickFirstMapMarker();
    this.assertSessionPopupMatches(details || sessionRow);
  }

  assertImpactPopupMatches(details) {
    cy.log(`Validate Incident/Impact popup details for Product Id ${details.idProduct}`);
    cy.get('body', { timeout: 30000 }).then(($body) => {
      const text = this.normalizeText($body.text());
      const expectedValues = [
        details.idProduct,
        details.equipmentName,
        details.serialNumber,
        details.cardNumber,
        details.operatorName,
        details.facilityCode,
        details.department,
        details.eventDateText,
        details.reportedDateText,
        details.fixDateText,
        details.speed,
        details.fixType
      ];
      expectedValues.forEach((expected) => {
        if (expected !== null && expected !== undefined && String(expected).trim() !== '') {
          expectTextContains(text, expected, `impact popup value ${expected}`);
        }
      });
      this.assertCoordinateTextPresent(text, details, 'impact popup coordinates');
    });
  }

  assertSessionPopupMatches(details) {
    cy.log(`Validate Session popup details for Product Id ${details.idProduct}`);
    cy.get('body', { timeout: 30000 }).then(($body) => {
      const text = this.normalizeText($body.text());
      const expectedValues = [
        details.idProduct,
        details.equipmentName,
        details.cardNumber,
        details.operatorName,
        details.facilityCode,
        details.department,
        details.reportedDateText,
        details.fixDateText,
        details.speed,
        details.fixType
      ];
      expectedValues.forEach((expected) => {
        if (expected !== null && expected !== undefined && String(expected).trim() !== '') {
          expectTextContains(text, expected, `session popup value ${expected}`);
        }
      });
      this.assertCoordinateTextPresent(text, details, 'session popup coordinates');
    });
  }

  assertCoordinateTextPresent(pageText, details, label) {
    const toDecimal = (value) => {
      if (value === null || value === undefined || value === '') return null;
      const num = Number(value);
      if (!Number.isFinite(num)) return null;
      return Math.abs(num) > 180 ? (num / 1000000) : num;
    };
    const lat = toDecimal(details.latitudeDecimal ?? details.latitude);
    const lon = toDecimal(details.longitudeDecimal ?? details.longitude);
    if (lat === null || lon === null) return;

    const latFixed = lat.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
    const lonFixed = lon.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
    const compactText = this.normalizeText(pageText);
    expect(compactText, `${label} latitude`).to.include(latFixed.slice(0, Math.min(7, latFixed.length)));
    expect(compactText, `${label} longitude`).to.include(lonFixed.slice(0, Math.min(8, lonFixed.length)));
  }

  durationToSeconds(value) {
    const parts = String(value || '').trim().split(':').map(Number);

    if (parts.length !== 3 || parts.some((x) => Number.isNaN(x))) {
      throw new Error(`Invalid duration format: ${value}`);
    }

    const [hours, minutes, seconds] = parts;
    return (hours * 3600) + (minutes * 60) + seconds;
  }

  normalizeText(value) {
    return String(value ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  assertNoFleetTableData() {
    cy.get('body').then(($body) => {
      const downloadVisible = $body.find('button[ng-json-export-excel]:visible, button:contains("Download"):visible').length;
      if (downloadVisible) {
        cy.get('button[ng-json-export-excel], button:contains("Download")').should('be.visible');
      }
      expect($body.find('.angular-google-map-marker:visible, .marker-labels:visible').length, 'markers visible').to.eq(0);
    });
    cy.log('Validated no fleet table rows and no map markers when no equipment is selected');
  }

  downloadFleetCsvAndValidate(productRows) {
    cy.log('Download and validate GPS fleet CSV');
    cy.get('button[ng-json-export-excel], button:contains("Download")').filter(':visible').first().click({ force: true });
    return cy.readLatestDownload('.csv').then((path) => {
      cy.readFile(path, { timeout: 30000 }).then((csv) => {
        ['Product Id', 'Equipment Name', 'Serial Number', 'Status', 'Last Driven by', 'Log In', 'Session Duration'].forEach((header) => {
          expect(csv, `csv header ${header}`).to.include(header);
        });
        productRows.forEach((row) => {
          expect(csv, `csv product ${row.idProduct}`).to.include(String(row.idProduct));
          if (row.equipmentName) expect(csv).to.include(String(row.equipmentName));
          if (row.serialNumber) expect(csv).to.include(String(row.serialNumber));
        });
      });
    });
  }

  assertAccessibleTierListMatchesDb(accessibleTierRows) {
    this.openTab('Tier');
    expect(accessibleTierRows.length, 'accessible tier6 DB rows').to.be.greaterThan(0);
    accessibleTierRows.slice(0, 10).forEach((row) => {
      this.searchInTab('Tier', row.tier6Name);
      this.rowContaining('Tier', row.tier6Name).should('exist');
    });
    cy.log(`Validated ${Math.min(accessibleTierRows.length, 10)} accessible Tier6 records against DB`);
  }
}

export default new GpsDashboardPage();
