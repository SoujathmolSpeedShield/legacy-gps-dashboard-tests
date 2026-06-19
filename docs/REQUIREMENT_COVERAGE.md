# GPS Dashboard Requirement Coverage

| Requirement | Automation coverage |
|---|---|
| GPS Dashboard can be accessed from GPS Dashboard menu | `LegacyNavigationPage.goToGpsDashboardViaMenu()` tries menu item first, then direct URL fallback. |
| Tabs exist: Tier, Equipment, Session, Incident, Over Speed, Max Steer | `GpsDashboardPage.assertTabNames()` |
| Tier tab shows only accessible Tier6 names | DB task `getAccessibleTier6`; spec validates first accessible Tier6 rows can be searched in Tier grid. |
| Equipment tab shows active equipment only for selected Tier6 | DB task `getActiveEquipmentByTier6`; UI searches generated active product IDs. |
| No Tier6 selected means Equipment tab empty | First and second tests validate Equipment grid empty before selection and after unselect. |
| Session/Incident empty without selected Tier6/equipment | First and second tests validate empty Session and Incident grids. |
| Search Tier6 name | `selectTierByName()` uses Tier grid search input. |
| Search equipment by Product ID | `searchAndSelectEquipment()` uses Equipment grid search input. |
| Select equipment checkbox | `searchAndSelectEquipment()` clicks row checkbox. |
| Date fields control Session/Incident query | `setDateRange()` and SQL tasks use same date range. |
| Session tab validates selected equipment/date data | DB task `getSessionRows`; UI grid assertion in single equipment test. |
| Incident tab validates selected equipment/date data | DB task `getIncidentRows`; UI grid assertion in single equipment test. |
| Fleet data table displays when equipment selected | `assertFleetTableVisibleForProducts()` |
| No selected equipment means no fleet data | `assertNoFleetTableData()` |
| Map marker displayed for selected equipment | `assertMapMarkerCountAtLeast()` |
| Location marker popup data matches DB | DB task `getGpsLocationDetails`; `assertLocationPopupMatches()` |
| Multiple equipment selection shows multiple map locations and fleet rows | Multi-equipment test. |
| Click off hides Tier/Equipment/Session/Incident boxes | `hidePopupPanelsByClickingMap()` plus `assertFilterPanelsHidden()` |
| Download fleet CSV and validate headers/rows | `downloadFleetCsvAndValidate()` validates Product Id, Equipment Name, Serial Number, Status, Last Driven by, Log In, Session Duration. |
