const sql = require('mssql');
const fs = require('fs');
const path = require('path');

function normalizeDbConfig(config) {
  const db = config.env.db || {};
  return {
    server: process.env.DB_SERVER || db.server,
    database: process.env.DB_NAME || db.database,
    user: process.env.DB_USER || db.user,
    password: process.env.DB_PASSWORD || db.password,
    options: db.options || { encrypt: false, trustServerCertificate: true },
    requestTimeout: Number(process.env.DB_REQUEST_TIMEOUT || db.requestTimeout || 60000),
    pool: { max: 5, min: 0, idleTimeoutMillis: 30000 }
  };
}

function sqlString(value) {
  if (value === null || value === undefined || value === '') return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function dateString(value) {
  if (!value) return null;
  return String(value).replace('T', ' ').slice(0, 19);
}

function idList(values, fieldName) {
  const ids = (values || []).map(Number).filter(Number.isFinite);
  if (!ids.length) throw new Error(`${fieldName} received invalid id list: ${JSON.stringify(values)}`);
  return ids.join(',');
}

function formatDateTimeSql(expr) {
  return `REPLACE(CONVERT(varchar(11), ${expr}, 106), ' ', '-') + ' ' + CONVERT(varchar(8), ${expr}, 108)`;
}

function decimalCoordSql(expr) {
  return `CAST(CAST(${expr} AS decimal(18,6)) / 1000000.0 AS decimal(18,6))`;
}

function deviceWhereExpression(target) {
  if (target === 'FM1') return "UPPER(ISNULL(dt.deviceName, '')) LIKE '%FM1%'";
  if (target === 'VAM') return "UPPER(ISNULL(dt.deviceName, '')) LIKE '%VAM%' AND UPPER(ISNULL(dt.deviceName, '')) NOT LIKE '%NCEA%'";
  if (target === 'VAMNCEA') return "UPPER(REPLACE(ISNULL(dt.deviceName, ''), ' ', '')) LIKE '%VAMNCEA%'";
  return '1 = 1';
}

const GPS_STATUS_SCENARIOS = [
  {
    key: 'available',
    label: 'Available',
    sqlWhere: 'es.fkidTruckDerivedStatus IS NULL AND es.truckLastKnownStatus = 2'
  },
  {
    key: 'notAvailableTruckLastKnownStatus',
    label: 'Not Available - truckLastKnownStatus mapping',
    sqlWhere: 'es.fkidTruckDerivedStatus IS NULL AND (es.truckLastKnownStatus IS NULL OR es.truckLastKnownStatus <> 2)'
  },
  {
    key: 'notAvailableDerivedStatus',
    label: 'Not Available - TruckDerivedStatus mapping',
    sqlWhere: "es.fkidTruckDerivedStatus IS NOT NULL AND ISNULL(tds.StatusName, '') <> 'Available'"
  }
];

function statusDisplaySql() {
  return `CASE
            WHEN es.fkidTruckDerivedStatus IS NULL THEN
              CASE
                WHEN es.truckLastKnownStatus = 1 THEN 'Active'
                WHEN es.truckLastKnownStatus = 2 THEN 'Available'
                WHEN es.truckLastKnownStatus = 3 THEN 'No connectivity'
                WHEN es.truckLastKnownStatus = 4 THEN 'Awaiting connection'
                ELSE ISNULL(CAST(es.truckLastKnownStatus AS varchar(50)), '')
              END
            ELSE ISNULL(tds.StatusName, '')
          END`;
}

function statusScenarioByKey(key) {
  const scenario = GPS_STATUS_SCENARIOS.find((item) => item.key === key);
  if (!scenario) throw new Error(`Unknown GPS status scenario: ${key}`);
  return scenario;
}

module.exports = function sqlTasks(on, config) {
  let pool;

  async function getPool() {
    if (pool && pool.connected) return pool;
    const dbConfig = normalizeDbConfig(config);
    if (!dbConfig.password) {
      throw new Error('DB password is blank. Set DB_PASSWORD environment variable or cypress.env.json env.db.password before running DB-backed tests.');
    }
    pool = await sql.connect(dbConfig);
    return pool;
  }

  async function query(sqlText) {
    console.log(`Executing SQL query:\n${sqlText}`);
    const p = await getPool();
    const result = await p.request().query(sqlText);
    return result.recordset || [];
  }

async function getFleetTableRows({ equipmentIds }) {
  const ids = (equipmentIds || []).map(Number).filter(Number.isFinite);

  if (!ids.length) {
    throw new Error(`getFleetTableRows received invalid equipmentIds: ${JSON.stringify(equipmentIds)}`);
  }

  return query(`
    SELECT
        e.idEquipment,
        p.idProduct,
        e.equipmentName,
        e.serialNumber,

        CASE
            WHEN es.fkidTruckDerivedStatus IS NULL THEN
                CASE
                    WHEN es.truckLastKnownStatus = 1 THEN 'Active'
                    WHEN es.truckLastKnownStatus = 2 THEN 'Available'
                    WHEN es.truckLastKnownStatus = 3 THEN 'No connectivity'
                    WHEN es.truckLastKnownStatus = 4 THEN 'Awaiting connection'
                    ELSE ISNULL(CAST(es.truckLastKnownStatus AS varchar(50)), '')
                END
            ELSE ISNULL(tds.StatusName, '')
        END AS status,

        LTRIM(RTRIM(CONCAT(ISNULL(o.firstName, ''), ' ', ISNULL(o.lastName, '')))) AS lastDrivenBy,

        CASE
            WHEN
                (
                    CASE
                        WHEN es.fkidTruckDerivedStatus IS NULL THEN
                            CASE
                                WHEN es.truckLastKnownStatus = 1 THEN 'Active'
                                WHEN es.truckLastKnownStatus = 2 THEN 'Available'
                                WHEN es.truckLastKnownStatus = 3 THEN 'No connectivity'
                                WHEN es.truckLastKnownStatus = 4 THEN 'Awaiting connection'
                                ELSE ISNULL(CAST(es.truckLastKnownStatus AS varchar(50)), '')
                            END
                        ELSE ISNULL(tds.StatusName, '')
                    END
                ) <> 'Active'
            THEN 'N/A'
            WHEN es.lastTruckStatusEventDateTimeEq IS NULL THEN 'N/A'
            ELSE CONVERT(varchar(8), es.lastTruckStatusEventDateTimeEq, 108)
        END AS logIn,

        CASE
            WHEN
                (
                    CASE
                        WHEN es.fkidTruckDerivedStatus IS NULL THEN
                            CASE
                                WHEN es.truckLastKnownStatus = 1 THEN 'Active'
                                WHEN es.truckLastKnownStatus = 2 THEN 'Available'
                                WHEN es.truckLastKnownStatus = 3 THEN 'No connectivity'
                                WHEN es.truckLastKnownStatus = 4 THEN 'Awaiting connection'
                                ELSE ISNULL(CAST(es.truckLastKnownStatus AS varchar(50)), '')
                            END
                        ELSE ISNULL(tds.StatusName, '')
                    END
                ) = 'Active'
             AND es.lastTruckStatusEventDateTimeEq IS NOT NULL
            THEN CONVERT(
                varchar(8),
                DATEADD(
                    second,
                    DATEDIFF(
                        second,
                        es.lastTruckStatusEventDateTimeEq,
                        CAST(SYSDATETIMEOFFSET() AT TIME ZONE e.timeZoneID AS datetime)
                    ),
                    0
                ),
                108
            )
            ELSE ''
        END AS duration,

        '' AS fuelLevel

    FROM Equipment e WITH (NOLOCK)

    INNER JOIN Product p WITH (NOLOCK)
        ON p.idProduct = e.fkidProduct

    LEFT JOIN EqStatus es WITH (NOLOCK)
        ON es.fkidEquipment = e.idEquipment

    LEFT JOIN TruckDerivedStatus tds WITH (NOLOCK)
        ON tds.idTruckDerivedStatus = es.fkidTruckDerivedStatus

    LEFT JOIN [Operator] o WITH (NOLOCK)
        ON o.idOperator = es.fkidOperatorLast

    WHERE e.idEquipment IN (${ids.join(',')})

    ORDER BY p.idProduct;
  `);
}

  on('task', {
    async sql(queryText) {
      return query(queryText);
    },

    getFleetTableRows,

    async getLoggedInUser({ email }) {
      const rows = await query(`
        SELECT TOP 1
          ua.idUserAccount,
          ua.email,
          ua.fkidTierAllowedProfile,
          ua.fkidUserCategory,
          ua.userTierLevel,
          ua.userTierLevelID,
          ua.timeZoneID,
          ua.fkidCompany,
          ua.active
        FROM UserAccount ua WITH (NOLOCK)
        WHERE ua.email = ${sqlString(email)}
        ORDER BY ua.idUserAccount DESC;
      `);
      return rows[0] || null;
    },

async getAccessibleTier6({ email }) {
  return query(`
    DECLARE @email NVARCHAR(100) = ${sqlString(email)};

    ;WITH TierMap AS (
      SELECT DISTINCT
        t1.idTier1,
        t1.tier1Name,
        t2.idTier2,
        t2.tier2Name,
        t3.idTier3,
        t3.tier3Name,
        t4.idTier4,
        t4.tier4Name,
        t5.idTier5,
        t5.tier5Name,
        t6.idTier6,
        t6.tier6Name
      FROM Tier1 t1 WITH (NOLOCK)
      INNER JOIN Tier2 t2 WITH (NOLOCK)
        ON t2.fkidTier1 = t1.idTier1
      INNER JOIN Tier3 t3 WITH (NOLOCK)
        ON t3.fkidTier2 = t2.idTier2
      INNER JOIN Tier4 t4 WITH (NOLOCK)
        ON t4.fkidTier3 = t3.idTier3
      INNER JOIN Tier5 t5 WITH (NOLOCK)
        ON t5.fkidTier4 = t4.idTier4
      INNER JOIN Tier5Tier6Link t56 WITH (NOLOCK)
        ON t56.fkidTier5 = t5.idTier5
      INNER JOIN Tier6 t6 WITH (NOLOCK)
        ON t6.idTier6 = t56.fkidTier6
    )
    SELECT DISTINCT
      tm.idTier6,
      tm.tier6Name
    FROM UserAccount ua WITH (NOLOCK)
    INNER JOIN TierAllowed ta WITH (NOLOCK)
      ON ta.fkidTierAllowedProfile = ua.fkidTierAllowedProfile
    INNER JOIN TierMap tm
      ON (
            (ta.tierLevel = 1 AND ta.fkidTier = tm.idTier1)
         OR (ta.tierLevel = 2 AND ta.fkidTier = tm.idTier2)
         OR (ta.tierLevel = 3 AND ta.fkidTier = tm.idTier3)
         OR (ta.tierLevel = 4 AND ta.fkidTier = tm.idTier4)
         OR (ta.tierLevel = 5 AND ta.fkidTier = tm.idTier5)
         OR (ta.tierLevel = 6 AND ta.fkidTier = tm.idTier6)
      )
    WHERE ua.email = @email
      AND ua.active = 1
      AND (
            (ua.userTierLevel = 1 AND ua.userTierLevelID = tm.idTier1)
         OR (ua.userTierLevel = 2 AND ua.userTierLevelID = tm.idTier2)
         OR (ua.userTierLevel = 3 AND ua.userTierLevelID = tm.idTier3)
         OR (ua.userTierLevel = 4 AND ua.userTierLevelID = tm.idTier4)
         OR (ua.userTierLevel = 5 AND ua.userTierLevelID = tm.idTier5)
         OR (ua.userTierLevel = 6 AND ua.userTierLevelID = tm.idTier6)
      )
    ORDER BY tm.tier6Name;
  `);
},

    async getActiveEquipmentByTier6({ email, tier6Name, productId }) {
      const filter = productId ? `AND p.idProduct = ${Number(productId)}` : '';
      return query(`
        DECLARE @email NVARCHAR(100) = ${sqlString(email)};
        DECLARE @tier6Name NVARCHAR(100) = ${sqlString(tier6Name)};

        ;WITH TierMap AS (
          SELECT DISTINCT
            t1.idTier1,
            t2.idTier2,
            t3.idTier3,
            t4.idTier4,
            t5.idTier5,
            t6.idTier6,
            t6.tier6Name
          FROM Tier1 t1 WITH (NOLOCK)
          INNER JOIN Tier2 t2 WITH (NOLOCK)
            ON t2.fkidTier1 = t1.idTier1
          INNER JOIN Tier3 t3 WITH (NOLOCK)
            ON t3.fkidTier2 = t2.idTier2
          INNER JOIN Tier4 t4 WITH (NOLOCK)
            ON t4.fkidTier3 = t3.idTier3
          INNER JOIN Tier5 t5 WITH (NOLOCK)
            ON t5.fkidTier4 = t4.idTier4
          INNER JOIN Tier5Tier6Link t56 WITH (NOLOCK)
            ON t56.fkidTier5 = t5.idTier5
          INNER JOIN Tier6 t6 WITH (NOLOCK)
            ON t6.idTier6 = t56.fkidTier6
        ),
        Accessible AS (
          SELECT DISTINCT
            tm.idTier6,
            tm.tier6Name
          FROM UserAccount ua WITH (NOLOCK)
          INNER JOIN TierAllowed ta WITH (NOLOCK)
            ON ta.fkidTierAllowedProfile = ua.fkidTierAllowedProfile
          INNER JOIN TierMap tm
            ON (
                  (ta.tierLevel = 1 AND ta.fkidTier = tm.idTier1)
               OR (ta.tierLevel = 2 AND ta.fkidTier = tm.idTier2)
               OR (ta.tierLevel = 3 AND ta.fkidTier = tm.idTier3)
               OR (ta.tierLevel = 4 AND ta.fkidTier = tm.idTier4)
               OR (ta.tierLevel = 5 AND ta.fkidTier = tm.idTier5)
               OR (ta.tierLevel = 6 AND ta.fkidTier = tm.idTier6)
            )
          WHERE ua.email = @email
            AND ua.active = 1
            AND (
                  (ua.userTierLevel = 1 AND ua.userTierLevelID = tm.idTier1)
               OR (ua.userTierLevel = 2 AND ua.userTierLevelID = tm.idTier2)
               OR (ua.userTierLevel = 3 AND ua.userTierLevelID = tm.idTier3)
               OR (ua.userTierLevel = 4 AND ua.userTierLevelID = tm.idTier4)
               OR (ua.userTierLevel = 5 AND ua.userTierLevelID = tm.idTier5)
               OR (ua.userTierLevel = 6 AND ua.userTierLevelID = tm.idTier6)
            )
        )
        SELECT
          e.idEquipment,
          e.equipmentName,
          e.serialNumber,
          e.assetID,
          e.serviceID,
          e.fkidTier6,
          a.tier6Name,
          p.idProduct,
          p.productName,
          dt.deviceName,
          es.lastKnownStatusDateTimeEq,
          es.truckLastKnownStatus,
          es.fkidTruckDerivedStatus,
          es.fkidOperatorLast,
          es.fkidGPSPositionEvent
        FROM Accessible a
        INNER JOIN Equipment e WITH (NOLOCK)
          ON e.fkidTier6 = a.idTier6
         AND e.active = 1
        LEFT JOIN Product p WITH (NOLOCK)
          ON p.idProduct = e.fkidProduct
        LEFT JOIN DeviceType dt WITH (NOLOCK)
          ON dt.idDeviceType = p.fkidDeviceType
        LEFT JOIN EqStatus es WITH (NOLOCK)
          ON es.fkidEquipment = e.idEquipment
        WHERE a.tier6Name = @tier6Name
          ${filter}
        ORDER BY p.idProduct;
      `);
    },

    async getSessionRows({ equipmentIds, from, to }) {
      const ids = idList(equipmentIds, 'getSessionRows');
      const fromSql = dateString(from);
      const toSql = dateString(to);
      return query(`
        SELECT
          se.idSessionEvent,
          se.fkidEquipment,
          e.fkidProduct AS idProduct,
          e.equipmentName,
          e.serialNumber,
          se.fkidOperator,
          op.cardNumber,
          LTRIM(RTRIM(COALESCE(op.firstName,'') + ' ' + COALESCE(op.lastName,''))) AS operatorName,
          op.facilityCode,
          t6.tier6Name AS department,
          t6.tier6Name,
          se.startDateTimeEq,
          se.endDateTimeEq,
          REPLACE(CONVERT(varchar(11), se.startDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), se.startDateTimeEq, 108) AS startDateText,
          REPLACE(CONVERT(varchar(11), se.endDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), se.endDateTimeEq, 108) AS endDateText,
          se.sessionSetId,
          DATEDIFF(SECOND, se.startDateTimeEq, COALESCE(se.endDateTimeEq, GETDATE())) AS durationSeconds
        FROM SessionEvent se WITH (NOLOCK)
        INNER JOIN Equipment e WITH (NOLOCK) ON e.idEquipment = se.fkidEquipment
        INNER JOIN Tier6 t6 WITH (NOLOCK) ON t6.idTier6 = e.fkidTier6
        LEFT JOIN [Operator] op WITH (NOLOCK) ON op.idOperator = se.fkidOperator
        WHERE se.fkidEquipment IN (${ids})
          AND se.isValid = 1
          ${fromSql ? `AND se.startDateTimeEq >= ${sqlString(fromSql)}` : ''}
          ${toSql ? `AND se.startDateTimeEq <= ${sqlString(toSql)}` : ''}
        ORDER BY se.startDateTimeEq DESC, se.idSessionEvent DESC;
      `);
    },

    async getIncidentRows({ equipmentId, equipmentIds, fromDate, toDate, from, to }) {
      const effectiveIds = equipmentIds || (equipmentId !== undefined ? [equipmentId] : []);
      const ids = idList(effectiveIds, 'getIncidentRows');
      const fromSql = dateString(fromDate || from);
      const toSql = dateString(toDate || to);

      if (!fromSql || !toSql) {
        throw new Error(`getIncidentRows received invalid dates. fromDate=${fromDate || from}, toDate=${toDate || to}`);
      }

      return query(`
        SELECT
            ie.idImpactEvent,
            ie.fkidEquipment,
            e.fkidProduct AS idProduct,
            e.equipmentName,
            e.serialNumber,
            ie.eventDateTimeEq,
            ie.eventDateEq,
            ie.eventTimeEq,
            REPLACE(CONVERT(varchar(11), ie.eventDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), ie.eventDateTimeEq, 108) AS dateText,
            ie.fkidEventType,
            ie.fkidOperator,
            LTRIM(RTRIM(CONCAT(ISNULL(o.firstName, ''), ' ', ISNULL(o.lastName, '')))) AS operatorName,
            t6.tier6Name AS department,
            t6.tier6Name,
            ie.peakMagXaxis,
            ie.peakMagYaxis,
            ie.peakMagZaxis,
            ie.peakMagCalculated,
            ie.peakAngleCalculated,
            ie.highThreshold,
            ie.horizontalThreshold,
            ie.verticalThreshold,
            ie.computedMag,
            ie.computedHorizontalMagCalculatedTransformed,
            ie.computedVerticalMagCalculatedTransformed,
            ie.gpsPositionID,
            gpe.idGPSPositionEvent,
            gpe.positionID,
            gpe.latitude,
            gpe.longitude,
            CAST(CAST(gpe.latitude AS decimal(18,6)) / 1000000.0 AS decimal(18,6)) AS latitudeDecimal,
            CAST(CAST(gpe.longitude AS decimal(18,6)) / 1000000.0 AS decimal(18,6)) AS longitudeDecimal,
            gpe.lastGPSDateTimeEq AS fixDate,
            REPLACE(CONVERT(varchar(11), gpe.lastGPSDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), gpe.lastGPSDateTimeEq, 108) AS fixDateText,
            gpe.eventDateTimeEq AS reportedDate,
            REPLACE(CONVERT(varchar(11), gpe.eventDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), gpe.eventDateTimeEq, 108) AS reportedDateText,
            gpe.speed,
            gpe.fixType,
            gpe.truckStatus,
            CAST(CAST(gpe.latitude AS decimal(18,6)) / 1000000.0 AS varchar(50)) + ', ' + CAST(CAST(gpe.longitude AS decimal(18,6)) / 1000000.0 AS varchar(50)) AS coordinatesText
        FROM ImpactEvent ie WITH (NOLOCK)
        INNER JOIN Equipment e WITH (NOLOCK)
            ON e.idEquipment = ie.fkidEquipment
        INNER JOIN GPSPositionEvent gpe WITH (NOLOCK)
            ON gpe.positionID = ie.gpsPositionID
           AND gpe.sessionSetID = ie.sessionSetID
           AND gpe.fkidOperator = ie.fkidOperator
           AND gpe.fkidEquipment = ie.fkidEquipment
           AND gpe.IsValid = 1
        LEFT JOIN [Operator] o WITH (NOLOCK)
            ON o.idOperator = ie.fkidOperator
        LEFT JOIN Tier6 t6 WITH (NOLOCK)
            ON t6.idTier6 = e.fkidTier6
        WHERE ie.fkidEquipment IN (${ids})
          AND ie.eventDateTimeEq >= ${sqlString(fromSql)}
          AND ie.eventDateTimeEq <= ${sqlString(toSql)}
          AND ISNULL(ie.fkidEventType, 0) <> 21
          AND ie.IsValid = 1
          AND ISNULL(ie.gpsPositionID, -1) >= 0
        ORDER BY ie.eventDateTimeEq DESC, ie.idImpactEvent DESC;
      `);
    },

    async getGpsLocationDetails({ equipmentIds }) {
  const ids = (equipmentIds || []).map(Number).filter(Number.isFinite);

  if (!ids.length) {
    throw new Error(`getGpsLocationDetails received invalid equipmentIds: ${JSON.stringify(equipmentIds)}`);
  }

  return query(`
    SELECT
        e.idEquipment,
        p.idProduct,
        e.equipmentName,
        e.serialNumber,

        es.lastGPSLatitude,
        es.lastGPSLongitude,
        CAST(es.lastGPSLatitude AS float) / 1000000.0 AS latitude,
        CAST(es.lastGPSLongitude AS float) / 1000000.0 AS longitude,

        es.lastGPSDateTimeEq,
        es.lastGPSDateTimeUTC,
        es.lastKnownStatusDateTimeEq,
        es.lastKnownStatusDateTimeUTC,
        es.lastTruckStatusEventDateTimeEq,
        es.lastTruckStatusEventDateTimeUTC,

        CASE
            WHEN es.fkidTruckDerivedStatus IS NULL THEN
                CASE
                    WHEN es.truckLastKnownStatus = 1 THEN 'Active'
                    WHEN es.truckLastKnownStatus = 2 THEN 'Available'
                    WHEN es.truckLastKnownStatus = 3 THEN 'No connectivity'
                    WHEN es.truckLastKnownStatus = 4 THEN 'Awaiting connection'
                    ELSE ISNULL(CAST(es.truckLastKnownStatus AS varchar(50)), '')
                END
            ELSE ISNULL(tds.StatusName, '')
        END AS status,

        LTRIM(RTRIM(CONCAT(ISNULL(o.firstName, ''), ' ', ISNULL(o.lastName, '')))) AS operatorName,
        o.cardNumber,
        o.facilityCode,

        t6.idTier6,
        t6.tier6Name,

        ISNULL(t6.tier6Name, '') AS departmentName,

        CASE
            WHEN es.lastGPSDateTimeEq IS NULL THEN ''
            ELSE CONVERT(varchar(20), es.lastGPSDateTimeEq, 120)
        END AS fixDate,

        CASE
            WHEN es.lastGPSDateTimeUTC IS NULL THEN ''
            ELSE CONVERT(varchar(20), es.lastGPSDateTimeUTC, 120)
        END AS reportedDate,

        CASE
            WHEN es.lastGPSLatitude IS NOT NULL AND es.lastGPSLongitude IS NOT NULL
            THEN CONCAT(
                CAST(CAST(es.lastGPSLatitude AS float) / 1000000.0 AS varchar(50)),
                ', ',
                CAST(CAST(es.lastGPSLongitude AS float) / 1000000.0 AS varchar(50))
            )
            ELSE ''
        END AS coordinates

    FROM Equipment e WITH (NOLOCK)

    INNER JOIN Product p WITH (NOLOCK)
        ON p.idProduct = e.fkidProduct

    LEFT JOIN Tier6 t6 WITH (NOLOCK)
        ON t6.idTier6 = e.fkidTier6

    LEFT JOIN EqStatus es WITH (NOLOCK)
        ON es.fkidEquipment = e.idEquipment

    LEFT JOIN TruckDerivedStatus tds WITH (NOLOCK)
        ON tds.idTruckDerivedStatus = es.fkidTruckDerivedStatus

    LEFT JOIN [Operator] o WITH (NOLOCK)
        ON o.idOperator = es.fkidOperatorLast

    WHERE e.idEquipment IN (${ids.join(',')})
      AND es.lastGPSLatitude IS NOT NULL
      AND es.lastGPSLongitude IS NOT NULL

    ORDER BY p.idProduct;
  `);
},

    async getImpactLocationDetails({ impactEventId }) {
      const id = Number(impactEventId);
      if (!Number.isFinite(id)) throw new Error(`getImpactLocationDetails received invalid impactEventId: ${impactEventId}`);
      const rows = await query(`
        SELECT
          ie.idImpactEvent,
          ie.fkidEquipment,
          e.fkidProduct AS idProduct,
          e.equipmentName,
          e.serialNumber,
          t6.tier6Name AS department,
          ie.fkidOperator,
          op.cardNumber,
          LTRIM(RTRIM(COALESCE(op.firstName,'') + ' ' + COALESCE(op.lastName,''))) AS operatorName,
          op.facilityCode,
          ie.fkidEventType,
          ie.eventDateTimeEq,
          REPLACE(CONVERT(varchar(11), ie.eventDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), ie.eventDateTimeEq, 108) AS eventDateText,
          ie.gpsPositionID,
          gpe.idGPSPositionEvent,
          gpe.positionID,
          gpe.latitude,
          gpe.longitude,
          CAST(CAST(gpe.latitude AS decimal(18,6)) / 1000000.0 AS decimal(18,6)) AS latitudeDecimal,
          CAST(CAST(gpe.longitude AS decimal(18,6)) / 1000000.0 AS decimal(18,6)) AS longitudeDecimal,
          gpe.eventDateTimeEq AS reportedDate,
          REPLACE(CONVERT(varchar(11), gpe.eventDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), gpe.eventDateTimeEq, 108) AS reportedDateText,
          gpe.lastGPSDateTimeEq AS fixDate,
          REPLACE(CONVERT(varchar(11), gpe.lastGPSDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), gpe.lastGPSDateTimeEq, 108) AS fixDateText,
          gpe.speed,
          gpe.fixType,
          gpe.truckStatus,
          CAST(CAST(gpe.latitude AS decimal(18,6)) / 1000000.0 AS varchar(50)) + ', ' + CAST(CAST(gpe.longitude AS decimal(18,6)) / 1000000.0 AS varchar(50)) AS coordinatesText
        FROM ImpactEvent ie WITH (NOLOCK)
        INNER JOIN Equipment e WITH (NOLOCK) ON e.idEquipment = ie.fkidEquipment
        INNER JOIN GPSPositionEvent gpe WITH (NOLOCK)
          ON gpe.positionID = ie.gpsPositionID
         AND gpe.sessionSetID = ie.sessionSetID
         AND gpe.fkidOperator = ie.fkidOperator
         AND gpe.fkidEquipment = ie.fkidEquipment
         AND gpe.IsValid = 1
        LEFT JOIN [Operator] op WITH (NOLOCK) ON op.idOperator = ie.fkidOperator
        LEFT JOIN Tier6 t6 WITH (NOLOCK) ON t6.idTier6 = e.fkidTier6
        WHERE ie.idImpactEvent = ${id}
          AND ISNULL(ie.fkidEventType, 0) <> 21
          AND ie.IsValid = 1
          AND ISNULL(ie.gpsPositionID, -1) >= 0;
      `);
      return rows[0] || null;
    },

    async getSessionLocationDetails({ sessionEventId }) {
      const id = Number(sessionEventId);
      if (!Number.isFinite(id)) throw new Error(`getSessionLocationDetails received invalid sessionEventId: ${sessionEventId}`);
      const rows = await query(`
        SELECT TOP 1
          se.idSessionEvent,
          se.fkidEquipment,
          e.fkidProduct AS idProduct,
          e.equipmentName,
          e.serialNumber,
          t6.tier6Name AS department,
          se.fkidOperator,
          op.cardNumber,
          LTRIM(RTRIM(COALESCE(op.firstName,'') + ' ' + COALESCE(op.lastName,''))) AS operatorName,
          op.facilityCode,
          se.sessionSetID,
          gpe.idGPSPositionEvent,
          gpe.positionID,
          gpe.latitude,
          gpe.longitude,
          CAST(CAST(gpe.latitude AS decimal(18,6)) / 1000000.0 AS decimal(18,6)) AS latitudeDecimal,
          CAST(CAST(gpe.longitude AS decimal(18,6)) / 1000000.0 AS decimal(18,6)) AS longitudeDecimal,
          gpe.eventDateTimeEq AS reportedDate,
          REPLACE(CONVERT(varchar(11), gpe.eventDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), gpe.eventDateTimeEq, 108) AS reportedDateText,
          gpe.lastGPSDateTimeEq AS fixDate,
          REPLACE(CONVERT(varchar(11), gpe.lastGPSDateTimeEq, 106), ' ', '-') + ' ' + CONVERT(varchar(8), gpe.lastGPSDateTimeEq, 108) AS fixDateText,
          gpe.speed,
          gpe.fixType,
          gpe.truckStatus,
          CAST(CAST(gpe.latitude AS decimal(18,6)) / 1000000.0 AS varchar(50)) + ', ' + CAST(CAST(gpe.longitude AS decimal(18,6)) / 1000000.0 AS varchar(50)) AS coordinatesText
        FROM SessionEvent se WITH (NOLOCK)
        INNER JOIN Equipment e WITH (NOLOCK) ON e.idEquipment = se.fkidEquipment
        INNER JOIN GPSPositionEvent gpe WITH (NOLOCK)
          ON gpe.fkidEquipment = se.fkidEquipment
         AND gpe.sessionSetID = se.sessionSetID
         AND gpe.fkidOperator = se.fkidOperator
         AND gpe.IsValid = 1
        LEFT JOIN [Operator] op WITH (NOLOCK) ON op.idOperator = se.fkidOperator
        LEFT JOIN Tier6 t6 WITH (NOLOCK) ON t6.idTier6 = e.fkidTier6
        WHERE se.idSessionEvent = ${id}
          AND se.isValid = 1
        ORDER BY gpe.lastGPSDateTimeEq DESC, gpe.idGPSPositionEvent DESC;
      `);
      return rows[0] || null;
    },

    latestDownload({ downloadsFolder, extension = '.csv' }) {
      const folder = downloadsFolder || config.downloadsFolder;
      if (!fs.existsSync(folder)) return null;
      const files = fs.readdirSync(folder)
        .filter((f) => f.toLowerCase().endsWith(extension.toLowerCase()))
        .map((f) => ({ fileName: f, path: path.join(folder, f), mtime: fs.statSync(path.join(folder, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      return files[0] || null;
    },

async generateGpsDashboardTestData({ email, preferredTier6Name, preferredProductId, from, to }) {
  const fromSql = dateString(from);
  const toSql = dateString(to);
  const preferredProductSql = preferredProductId ? Number(preferredProductId) : 'NULL';
  const preferredTierSql = sqlString(preferredTier6Name);
  const deviceTypes = ['FM1', 'VAM', 'VAMNCEA'];
  const statusScenarioDeviceTypes = ['FM1', 'VAM'];
  const byDeviceType = {};

  const candidateQuery = ({ deviceType, extraWhere = '' }) => `
      DECLARE @email NVARCHAR(100) = ${sqlString(email)};
      DECLARE @tier6Name NVARCHAR(100) = ${preferredTierSql};
      DECLARE @productId BIGINT = ${preferredProductSql};

      ;WITH TierMap AS (
        SELECT DISTINCT
          t1.idTier1,
          t1.tier1Name,
          t2.idTier2,
          t2.tier2Name,
          t3.idTier3,
          t3.tier3Name,
          t4.idTier4,
          t4.tier4Name,
          t5.idTier5,
          t5.tier5Name,
          t6.idTier6,
          t6.tier6Name
        FROM Tier1 t1 WITH (NOLOCK)
        INNER JOIN Tier2 t2 WITH (NOLOCK)
          ON t2.fkidTier1 = t1.idTier1
        INNER JOIN Tier3 t3 WITH (NOLOCK)
          ON t3.fkidTier2 = t2.idTier2
        INNER JOIN Tier4 t4 WITH (NOLOCK)
          ON t4.fkidTier3 = t3.idTier3
        INNER JOIN Tier5 t5 WITH (NOLOCK)
          ON t5.fkidTier4 = t4.idTier4
        INNER JOIN Tier5Tier6Link t56 WITH (NOLOCK)
          ON t56.fkidTier5 = t5.idTier5
        INNER JOIN Tier6 t6 WITH (NOLOCK)
          ON t6.idTier6 = t56.fkidTier6
      ),
      Accessible AS (
        SELECT DISTINCT
          tm.idTier6,
          tm.tier6Name
        FROM UserAccount ua WITH (NOLOCK)
        INNER JOIN TierAllowed ta WITH (NOLOCK)
          ON ta.fkidTierAllowedProfile = ua.fkidTierAllowedProfile
        INNER JOIN TierMap tm
          ON (
                (ta.tierLevel = 1 AND ta.fkidTier = tm.idTier1)
             OR (ta.tierLevel = 2 AND ta.fkidTier = tm.idTier2)
             OR (ta.tierLevel = 3 AND ta.fkidTier = tm.idTier3)
             OR (ta.tierLevel = 4 AND ta.fkidTier = tm.idTier4)
             OR (ta.tierLevel = 5 AND ta.fkidTier = tm.idTier5)
             OR (ta.tierLevel = 6 AND ta.fkidTier = tm.idTier6)
          )
        WHERE ua.email = @email
          AND ua.active = 1
          AND (
                (ua.userTierLevel = 1 AND ua.userTierLevelID = tm.idTier1)
             OR (ua.userTierLevel = 2 AND ua.userTierLevelID = tm.idTier2)
             OR (ua.userTierLevel = 3 AND ua.userTierLevelID = tm.idTier3)
             OR (ua.userTierLevel = 4 AND ua.userTierLevelID = tm.idTier4)
             OR (ua.userTierLevel = 5 AND ua.userTierLevelID = tm.idTier5)
             OR (ua.userTierLevel = 6 AND ua.userTierLevelID = tm.idTier6)
          )
      ),
      Candidate AS (
        SELECT
          CASE
            WHEN @tier6Name IS NOT NULL AND a.tier6Name = @tier6Name THEN 0
            ELSE 1
          END AS tierRank,
          CASE
            WHEN @productId IS NOT NULL AND p.idProduct = @productId THEN 0
            ELSE 1
          END AS productRank,
          a.idTier6,
          a.tier6Name,
          e.idEquipment,
          e.equipmentName,
          e.serialNumber,
          p.idProduct,
          dt.deviceName,
          es.fkidGPSPositionEvent,
          es.lastKnownStatusDateTimeEq,
          es.fkidOperatorLast,
          es.lastGPSLatitude,
          es.lastGPSLongitude,
          es.truckLastKnownStatus,
          es.fkidTruckDerivedStatus,
          tds.StatusName AS derivedStatusName,
          ${statusDisplaySql()} AS status,
          (
            SELECT COUNT(1)
            FROM SessionEvent se WITH (NOLOCK)
            WHERE se.fkidEquipment = e.idEquipment
              AND se.isValid = 1
              ${fromSql ? `AND se.startDateTimeEq >= ${sqlString(fromSql)}` : ''}
              ${toSql ? `AND se.startDateTimeEq <= ${sqlString(toSql)}` : ''}
          ) AS sessionCount,
          (
            SELECT COUNT(1)
            FROM ImpactEvent ie WITH (NOLOCK)
            INNER JOIN GPSPositionEvent gpe WITH (NOLOCK)
              ON gpe.positionID = ie.gpsPositionID
             AND gpe.sessionSetID = ie.sessionSetID
             AND gpe.fkidOperator = ie.fkidOperator
             AND gpe.fkidEquipment = ie.fkidEquipment
             AND gpe.IsValid = 1
            WHERE ie.fkidEquipment = e.idEquipment
              ${fromSql ? `AND ie.eventDateTimeEq >= ${sqlString(fromSql)}` : ''}
              ${toSql ? `AND ie.eventDateTimeEq <= ${sqlString(toSql)}` : ''}
              AND ISNULL(ie.fkidEventType, 0) <> 21
              AND ie.IsValid = 1
              AND ISNULL(ie.gpsPositionID, -1) >= 0
          ) AS impactCount
        FROM Accessible a
        INNER JOIN Equipment e WITH (NOLOCK)
          ON e.fkidTier6 = a.idTier6
         AND e.active = 1
        INNER JOIN Product p WITH (NOLOCK)
          ON p.idProduct = e.fkidProduct
        LEFT JOIN DeviceType dt WITH (NOLOCK)
          ON dt.idDeviceType = p.fkidDeviceType
        LEFT JOIN EqStatus es WITH (NOLOCK)
          ON es.fkidEquipment = e.idEquipment
        LEFT JOIN TruckDerivedStatus tds WITH (NOLOCK)
          ON tds.idTruckDerivedStatus = es.fkidTruckDerivedStatus
        WHERE (${deviceWhereExpression(deviceType)})
          ${extraWhere ? `AND (${extraWhere})` : ''}
      )
      SELECT *
      FROM Candidate
      WHERE sessionCount > 0
        AND impactCount > 0
      ORDER BY
        tierRank,
        productRank,
        CASE WHEN fkidGPSPositionEvent IS NULL THEN 1 ELSE 0 END,
        CASE WHEN lastGPSLatitude IS NULL OR lastGPSLongitude IS NULL THEN 1 ELSE 0 END,
        sessionCount DESC,
        impactCount DESC,
        idProduct;
    `;

  for (const deviceType of deviceTypes) {
    const rows = await query(candidateQuery({ deviceType }));

    if (!rows.length) {
      const missingReason = `No accessible ${deviceType} GPS dashboard equipment found for ${email} with at least one valid SessionEvent and one ImpactEvent where fkidEventType <> 21 in range ${from || ''} to ${to || ''}.`;
      byDeviceType[deviceType] = {
        deviceType,
        missing: true,
        missingReason,
        tier6Name: null,
        primaryEquipment: null,
        secondaryEquipment: null,
        allCandidates: [],
        statusScenarios: {}
      };
    } else {
      byDeviceType[deviceType] = {
        deviceType,
        missing: false,
        missingReason: null,
        tier6Name: rows[0].tier6Name,
        primaryEquipment: rows[0],
        secondaryEquipment:
          rows.find((x) => x.idEquipment !== rows[0].idEquipment && x.tier6Name === rows[0].tier6Name)
          || rows.find((x) => x.idEquipment !== rows[0].idEquipment)
          || null,
        allCandidates: rows,
        statusScenarios: {}
      };
    }

    if (statusScenarioDeviceTypes.includes(deviceType)) {
      for (const scenario of GPS_STATUS_SCENARIOS) {
        const scenarioRows = await query(candidateQuery({
          deviceType,
          extraWhere: scenario.sqlWhere
        }));

        if (!scenarioRows.length) {
          byDeviceType[deviceType].statusScenarios[scenario.key] = {
            key: scenario.key,
            label: scenario.label,
            missing: true,
            missingReason: `No accessible ${deviceType} GPS Dashboard equipment found for status scenario "${scenario.label}" with at least one valid SessionEvent and one ImpactEvent where fkidEventType <> 21 in range ${from || ''} to ${to || ''}.`,
            tier6Name: null,
            primaryEquipment: null,
            allCandidates: []
          };
        } else {
          byDeviceType[deviceType].statusScenarios[scenario.key] = {
            key: scenario.key,
            label: scenario.label,
            missing: false,
            missingReason: null,
            tier6Name: scenarioRows[0].tier6Name,
            primaryEquipment: scenarioRows[0],
            allCandidates: scenarioRows
          };
        }
      }
    }
  }

  const first = [byDeviceType.FM1, byDeviceType.VAM, byDeviceType.VAMNCEA].find((item) => item && !item.missing) || byDeviceType.FM1 || byDeviceType.VAM || byDeviceType.VAMNCEA;

  return {
    tier6Name: first ? first.tier6Name : null,
    primaryEquipment: first ? first.primaryEquipment : null,
    secondaryEquipment: first ? first.secondaryEquipment : null,
    allCandidates: first ? first.allCandidates : [],
    byDeviceType,
    statusScenarios: GPS_STATUS_SCENARIOS.map(({ key, label }) => ({ key, label }))
  };
}




  });
};
