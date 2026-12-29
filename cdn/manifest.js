import { createDependencies } from './dependencies.js';
// The trusted Lab host owns the provider catalogue. App metadata cannot supply code.
export const vueVersion = '3.5.48';
export const policies = {
    contacts: [],
    projects: [{ name: 'vue', range: '^3.5.0' }]
};
export function labDependencies(loadVue) {
    return createDependencies({ ...policies, host: [{ name: 'vue', range: '~3.5.0' }] }, [{ name: 'vue', version: vueVersion, load: loadVue }]);
}
const pins = labDependencies(() => undefined).lock;
export const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export function checkId(id) {
    if (!['contacts', 'projects'].includes(id))
        throw Error('Invalid application');
}
export function check(id, version) {
    checkId(id);
    if (typeof version !== 'string' ||
        version.length > 48 || !versionPattern.test(version))
        throw Error('Invalid release');
}
function legacy(id, version, hash) {
    check(id, version);
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash))
        throw Error('Invalid SHA-256');
    const entry = '/releases/' + id + '/' + version + '/app.js';
    return { schemaVersion: 1, id, version, route: '/' + id, entry, runtimeRange: '0.3.x',
        buildId: hash, files: [{ path: entry, sha256: hash }] };
}
export function manifest(id, version, hash) {
    const base = legacy(id, version, hash);
    const dependencies = policies[id];
    return { ...base, runtimeRange: '1.0.x', schemaVersion: 2, dependencies,
        lock: pins.filter(pin => dependencies.some(d => d.name === pin.name)) };
}
// Only legacy releases without a schema pin can use the pre-S6 manifest.
export function validate(data, id, version, hash, schema) {
    const expected = manifest(id, version, hash);
    if (schema !== undefined && schema !== 2)
        throw Error('Unsupported schema');
    function matches(actual, spec) {
        if (!spec || typeof spec !== 'object')
            return actual === spec;
        if (!actual || typeof actual !== 'object' || Array.isArray(actual) !== Array.isArray(spec))
            return false;
        return Object.keys(actual).length === Object.keys(spec).length &&
            Object.entries(spec).every(([k, v]) => matches(actual[k], v));
    }
    if (schema === undefined && matches(data, legacy(id, version, hash)))
        return { ...expected, runtimeRange: '0.3.x', schemaVersion: 1 };
    const preview = { ...expected, runtimeRange: '0.3.x' };
    if (matches(data, preview))
        return preview;
    if (!matches(data, expected))
        throw Error('Manifest mismatch');
    return expected;
}
