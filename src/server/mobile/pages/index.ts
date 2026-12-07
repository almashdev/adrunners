// REQ-094: the page builders. Each area adds its own file under pages/ (importing registerPage from './registry') and one import
// line below. The registry itself is in registry.ts so the area files never import this file in a cycle.
export * from './registry';

// Areas: add one import line per file here (each file calls registerPage at load).
import './site';
import './seo';
