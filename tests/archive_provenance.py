"""Read-only Git/content proof for an already recorded frozen benchmark archive.
A general dirty flag does not describe which inputs changed. Prove the actual
recorded inputs instead, retaining the original flag and all archive bytes.
"""
import hashlib,re,subprocess
from pathlib import PurePosixPath


def verify_committed_sources(repository, manifest, candidate, preparation_commit, freeze_path, freeze_sha256, required_manifest_paths):
    digest=lambda b:hashlib.sha256(b).hexdigest()
    commit=manifest.get('sourceCommit')
    assert isinstance(commit,str) and re.fullmatch(r'[a-f0-9]{40}',commit),'Missing or invalid recorded source commit.'
    assert manifest.get('workingTreeDirty') is None or isinstance(manifest.get('workingTreeDirty'),bool),'Invalid original dirty flag.'
    def git(*args):
        return subprocess.check_output(['git',*args],cwd=repository,stderr=subprocess.PIPE)
    assert git('rev-parse',commit+'^{commit}').decode().strip()==commit,'Recorded commit is not available.'
    git('merge-base','--is-ancestor',preparation_commit,commit)
    frozen=git('show',commit+':'+freeze_path)
    assert digest(frozen)==freeze_sha256,'Recorded commit does not contain the pinned V5.3 freeze.'
    # Do not trust a shortened source manifest or dependency freeze supplied by
    # an artifact. Caller also pins the complete original candidate freeze.
    expected={x['path']:x['sha256'] for x in candidate['sourceFiles']}
    recorded={}
    for source in manifest['sourceFiles']:
        path=source['path'];p=PurePosixPath(path)
        assert not p.is_absolute() and '..' not in p.parts and ':' not in path and '\\' not in path,'Unsafe recorded source path.'
        assert path not in recorded,'Duplicate source identity.'
        assert re.fullmatch(r'[a-f0-9]{64}',source['sha256']),'Invalid recorded source hash.'
        recorded[path]=source['sha256']
    assert set(recorded)==set(required_manifest_paths),'Incomplete or unexpected recorded source manifest.'
    # Runtime source files named by the manifest plus every frozen dependency
    # must match committed bytes. Frozen investigation configs may not appear
    # in the original report manifest, so verify that union explicitly.
    overlap=set(expected)&set(recorded)
    assert all(expected[p]==recorded[p] for p in overlap),'Recorded source conflicts with frozen dependency.'
    proof={**expected,**recorded}
    for path,sha in proof.items():
        assert digest(git('show',commit+':'+path))==sha,'Source differs from recorded commit: '+path
    return {'sourceCommit':commit,'originalWorkingTreeDirty':manifest.get('workingTreeDirty'),
            'verifiedCommittedSources':len(proof),
            'scope':'Recorded and frozen source bytes match the recorded commit; the original dirty flag is retained, not reclassified.'}
