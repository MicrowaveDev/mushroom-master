from pathlib import Path
from hashlib import sha256
from subprocess import check_output
from base64 import b64encode
source = '.agent/tasks/home-field-c/stride-6825060/thalla.png'
png = check_output(['git','show','e4c5824fb50190ba4380ae293328ab3f30364ce3:'+source])
digest = sha256(png).hexdigest()
assert digest == '4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5'
assert png == Path(source).read_bytes() == Path('web/src/home-field/dev/thalla-draft.png').read_bytes()
print('identical source, HEAD base blob and dev copy', digest)
needles = [png,b64encode(png),digest.encode(),b'thalla-draft',b'stride-6825060',source.encode()]
for root in ['web/dist','web/public']:
    files = [f for f in Path(root).rglob('*') if f.is_file()]
    assert files
    for f in files:
        data = f.read_bytes()
        assert sha256(data).hexdigest() != digest and all(n not in data and n not in bytes(f) for n in needles), f
    print(root,len(files),'files, no identical digest, embedded bytes, base64, digest literal, draft name or task path')
