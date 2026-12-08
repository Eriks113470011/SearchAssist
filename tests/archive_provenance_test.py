import copy,hashlib,json,subprocess,tempfile,unittest
from pathlib import Path
from archive_provenance import verify_committed_sources

class ArchiveSourceProofTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
        self.git('init','-q');self.git('config','user.name','Test');self.git('config','user.email','test@example.invalid')
        self.path='source.mjs';self.content=b'export const value=1;\n';(self.root/self.path).write_bytes(self.content)
        self.git('add',self.path);self.git('commit','-qm','prepare');self.preparation=self.git('rev-parse','HEAD').decode().strip()
        self.sha=lambda b:hashlib.sha256(b).hexdigest()
        self.candidate={'sourceFiles':[{'path':self.path,'sha256':self.sha(self.content)}]}
        self.freeze_path='freeze.json';self.freeze=json.dumps(self.candidate).encode();(self.root/self.freeze_path).write_bytes(self.freeze)
        self.git('add',self.freeze_path);self.git('commit','-qm','freeze');self.commit=self.git('rev-parse','HEAD').decode().strip()
        self.manifest={'sourceCommit':self.commit,'workingTreeDirty':True,'sourceFiles':[{'path':self.path,'sha256':self.sha(self.content)},{'path':self.freeze_path,'sha256':self.sha(self.freeze)}]}
        self.required={self.path,self.freeze_path}
    def tearDown(self):self.temp.cleanup()
    def git(self,*args):return subprocess.check_output(['git',*args],cwd=self.root,stderr=subprocess.PIPE)
    def verify(self,manifest=None,candidate=None):
        return verify_committed_sources(self.root,manifest or self.manifest,candidate or self.candidate,self.preparation,self.freeze_path,self.sha(self.freeze),self.required)
    def test_untracked_file_does_not_change_source_proof_or_original_metadata(self):
        (self.root/'unrelated.txt').write_text('Untracked notes.');before=copy.deepcopy(self.manifest)
        proof=self.verify();self.assertTrue(proof['originalWorkingTreeDirty']);self.assertEqual(proof['verifiedCommittedSources'],2);self.assertEqual(self.manifest,before)
        self.assertEqual((self.root/'unrelated.txt').read_text(),'Untracked notes.')
    def test_each_original_flag_is_preserved(self):
        for flag in [False,True,None]:
            m=copy.deepcopy(self.manifest);m['workingTreeDirty']=flag;self.assertIs(self.verify(m)['originalWorkingTreeDirty'],flag)
    def test_recorded_input_not_in_commit_fails(self):
        m=copy.deepcopy(self.manifest);m['sourceFiles'][0]['sha256']=self.sha(b'changed input')
        with self.assertRaises(AssertionError):self.verify(m)
    def test_changed_candidate_dependency_fails(self):
        c=copy.deepcopy(self.candidate);c['sourceFiles'][0]['sha256']=self.sha(b'changed code')
        with self.assertRaises(AssertionError):self.verify(candidate=c)
    def test_shortened_and_duplicate_manifests_fail(self):
        for paths in [self.manifest['sourceFiles'][:1],self.manifest['sourceFiles']+[self.manifest['sourceFiles'][0]]]:
            m=copy.deepcopy(self.manifest);m['sourceFiles']=paths
            with self.assertRaises(AssertionError):self.verify(m)
    def test_missing_or_invalid_commit_fails(self):
        for commit in [None,'HEAD','a'*40]:
            m=copy.deepcopy(self.manifest);m['sourceCommit']=commit
            with self.assertRaises((AssertionError,subprocess.CalledProcessError)):self.verify(m)
    def test_unsafe_paths_fail(self):
        for path in ['../private','/absolute','source:other','source\\other']:
            m=copy.deepcopy(self.manifest);m['sourceFiles'][0]['path']=path
            with self.assertRaises(AssertionError):self.verify(m)

if __name__=='__main__':unittest.main()
