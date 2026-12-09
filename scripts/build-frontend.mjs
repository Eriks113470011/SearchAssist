import {buildResearchReports} from './build-research-reports.mjs';
import {cp, mkdir, rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Keep the archived benchmark interface byte-for-byte intact. The submission
// frontend uses that same application and engine through a presentation layer.
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'build');
await rm(output, {recursive: true, force: true});
await mkdir(output, {recursive: true});
await cp(path.join(root, 'dist'), path.join(output, 'core'), {recursive: true});
await cp(path.join(root, 'frontend'), output, {recursive: true});
await buildResearchReports({source: path.join(root, 'simulation-runs'), output});
console.log(`Submission frontend built: ${output}`);
