import {readdir,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {join} from 'node:path';

const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Publish only explicitly named report.html files from direct run directories.
// Never publish raw artifacts, database files, credentials or directory symlinks.
export async function buildResearchReports({source,output}) {
  const destination=join(output,'reports');
  await rm(destination,{recursive:true,force:true});await mkdir(destination,{recursive:true});
  let entries=[];
  try{entries=await readdir(source,{withFileTypes:true});}catch(error){if(error.code!=='ENOENT')throw error;}
  const reports=[];
  for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))) {
    if(!entry.isDirectory()||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,159}$/.test(entry.name))continue;
    const directory=join(source,entry.name);
    const files=await readdir(directory,{withFileTypes:true});
    if(!files.some(file=>file.name==='report.html'&&file.isFile()))continue;
    const report=await readFile(join(directory,'report.html'));
    const target=join(destination,entry.name);await mkdir(target,{recursive:true});
    await writeFile(join(target,'report.html'),report);
    reports.push(`<li><a href="./${encodeURIComponent(entry.name)}/report.html">${escape(entry.name)}</a></li>`);
  }
  await writeFile(join(destination,'index.html'),`<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local benchmark reports · SearchAssist</title><link rel="stylesheet" href="../research/research.css"></head><body><main><a href="../research/">← Research &amp; benchmarks</a><h1>Local benchmark reports</h1><p>Reports found in simulation-runs when the app was built. Run the matching verifier before interpreting a report; inclusion here does not certify a run.</p>${reports.length?`<ul>${reports.join('')}</ul>`:'<p>No reports found on this computer yet. Follow the benchmark commands on the research page.</p>'}<p>After generating a new report, restart the local app to refresh this list. Full CSVs, manifests and traces remain in each original run folder; only report.html is published here. Some reports may need those original artifacts for additional analysis.</p><p>Reports are local generated HTML. Only place reports from trusted project runs in simulation-runs. Study recordings and participant files are not included.</p></main></body></html>`);
  return reports.length;
}
