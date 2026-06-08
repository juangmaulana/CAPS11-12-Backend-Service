/**
 * Validate latitude/longitude (and optionally elevation).
 * Returns { valid: true, latitude, longitude, elevation } on success,
 * { valid: false, error } on failure.
 */
function validateGeolocation(latitude, longitude, elevation) {
    if (latitude === undefined || latitude === null || latitude === '' ||
        longitude === undefined || longitude === null || longitude === '') {
        return { valid: false, error: 'Latitude dan longitude harus disediakan' };
    }

    const lat = parseFloat(latitude);
    const lon = parseFloat(longitude);

    if (Number.isNaN(lat) || Number.isNaN(lon)) {
        return { valid: false, error: 'Latitude dan longitude harus berupa angka' };
    }

    if (lat < -90 || lat > 90) {
        return { valid: false, error: 'Latitude harus antara -90 dan 90' };
    }

    if (lon < -180 || lon > 180) {
        return { valid: false, error: 'Longitude harus antara -180 dan 180' };
    }

    let elev = null;
    if (elevation !== undefined && elevation !== null && elevation !== '') {
        elev = parseFloat(elevation);
        if (Number.isNaN(elev)) {
            return { valid: false, error: 'Elevation harus berupa angka' };
        }
        if (elev < -500 || elev > 9000) {
            return { valid: false, error: 'Elevation harus antara -500 dan 9000 meter' };
        }
    }

    return { valid: true, latitude: lat, longitude: lon, elevation: elev };
}

module.exports = { validateGeolocation };
