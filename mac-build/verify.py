from pathlib import Path
import sys, plistlib,struct,hashlib
root=Path(sys.argv[1])/'Contents'
sig=(root/'_CodeSignature/CodeResources').read_bytes()
info=(root/'Info.plist').read_bytes()
pl=plistlib.loads(info)
sha=lambda b:hashlib.sha256(b).digest()
for k,v in plistlib.loads(sig)['files2'].items():
    assert sha((root/k).read_bytes())==v['hash2']
f=(root/'MacOS'/pl['CFBundleExecutable']).read_bytes()
assert struct.unpack_from('>2I',f)==(0xcafebabe,2)
for i in range(2):
    cpu,sub,n,l,align=struct.unpack_from('>5I',f,8+20*i)
    assert cpu in (0x1000007,0x100000c)
    assert n%(1<<align)==0
    b=f[n:n+l]; pos=32
    assert struct.unpack_from('<2I',b)==(0xfeedfacf,cpu)
    libs=[]
    for j in range(struct.unpack_from('<I',b,16)[0]):
        op,size=struct.unpack_from('<2I',b,pos)
        if op==0x1d:
            off,length=struct.unpack_from('<2I',b,pos+8)
            sb=b[off:off+length]
        if op==0x0c:
            libs.append(b[pos+24:pos+size].rstrip(b'\0').decode())
        pos+=size
    print(hex(cpu),libs)
    magic,slen,count=struct.unpack_from('>3I',sb)
    assert magic==0xfade0cc0
    slots={}
    for j in range(count):
        slot,start=struct.unpack_from('>2I',sb,12+j*8)
        slots[slot]=sb[start:start+struct.unpack_from('>I',sb,start+4)[0]]
    code=slots[0]
    magic,clen,vers,flags,pointer,name,special,pages,limit,hs,algo,platform,pg=struct.unpack_from('>9I4B',code)
    assert magic==0xfade0c02 and flags&2 and hs==32 and algo==2 and special>=3 and limit==off
    assert code[name:].split(b'\0')[0].decode()==pl['CFBundleIdentifier']
    assert sha(info)==code[pointer-32:pointer] and sha(slots[2])==code[pointer-64:pointer-32] and sha(sig)==code[pointer-96:pointer-64]
    hashes=b''.join(sha(b[k:min(limit,k+2**pg)]) for k in range(0,limit,2**pg))
    assert hashes==code[pointer:pointer+pages*32]
    print('All',pages,'code pages, manifest, bundle ID and resources verified')
