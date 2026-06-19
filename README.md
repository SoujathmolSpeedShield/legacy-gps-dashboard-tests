# Legacy GPS Dashboard Cypress Automation Suite

This suite automates Legacy / HysterTracker GPS Dashboard regression checks using Cypress Page Object Model plus SQL Server validation.

## Scope covered

- Login to Legacy staging portal and handle landing/cookie/password/security popups when present.
- Open GPS Dashboard using menu navigation if available, otherwise direct route fallback.
- Verify all GPS Dashboard tabs: Tier, Equipment, Session, Incident, Over Speed, Max Steer.
- Validate Tier tab lists only accessible Tier6 values from `TierAllowed` for the logged-in user.
- Validate no Tier6 selected state: Equipment, Session, Incident grids empty; no fleet data and no selected map marker.
- Select Tier6 such as `LiftOne - rental`; validate Equipment tab has only active accessible equipment for that Tier6.
- Unselect Tier6 and validate equipment/session/incident grids reset to empty.
- Search equipment by Product ID such as `159265`, select it, validate fleet table and map marker.
- Validate Session tab rows against `SessionEvent` for selected equipment/date range.
- Validate Incident tab rows against `ImpactEvent` for selected equipment/date range.
- Validate map marker detail popup against `GPSPositionEvent`, `EqStatus`, `Operator`, `Tier6`, and `Equipment`.
- Validate multiple equipment selection shows multiple markers and fleet rows, and that clicking off hides Tier/Equipment/Session/Incident popup panels.
- Download fleet data CSV and validate headers and selected equipment rows.

## Install

```bash
npm install
```

Create `cypress.env.json` from `cypress.env.example.json`, then fill the Legacy password and DB password.

Passwords can also be supplied through environment variables:

```bash
DB_PASSWORD=your_db_password CYPRESS_login='{"username":"enduser.admin@speedshield.com","password":"your_portal_password"}' npm run cy:run:gps
```

## Run

```bash
npm run cy:run:gps
npm run report
```

HTML report output:

```text
cypress/reports/html/index.html
```

## Important implementation notes

- The suite uses ordered Cypress steps with `cy.orderedSteps(...)`, which is the same safe Cypress sequencing pattern used in the project source documents.
- The GPS dashboard is an older Angular/ng-grid page. The page object uses stable panel IDs from the supplied DOM: `divTierFilter`, `divEquipmentFilter`, `divSessionFilter`, `divIncidentFilter`, `divOverspeedFilter`, and `divOversteerFilter`.
- The fleet download button is selected by `button[ng-json-export-excel]` and its report fields are validated against the required CSV headers.
- SQL column names for `SessionEvent`, `ImpactEvent`, `GPSPositionEvent`, and `Operator` are based on the supplied requirements and database scripts. If your staging schema has a slight column naming difference, update only `cypress/tasks/sqlTasks.js`.

## Main files

```text
cypress/e2e/legacy-gps-dashboard/gps-dashboard.cy.js
cypress/pages/LegacyLoginPage.js
cypress/pages/LegacyNavigationPage.js
cypress/pages/GpsDashboardPage.js
cypress/tasks/sqlTasks.js
cypress/helpers/normalizers.js
cypress/support/commands.js
```
