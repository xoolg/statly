import struct, subprocess
from pathlib import Path
def pack(kind,blob):
    return kind.encode()+struct.pack('>I',len(blob)+8)+blob
icons=b''
for size in [16,32,64,128,512,1024]:
    if size !=1024: subprocess.run(['convert','logo1024.png','-resize',str(size)+'x'+str(size),'-strip','PNG32:logo%d.png'%size],check=True)
for t,n in [('icp4',16),('icp5',32),('icp6',64),('ic07',128),('ic08',256),('ic09',512),('ic10',1024),('ic11',32),('ic12',64),('ic13',256),('ic14',512)]:
    icons+=pack(t,Path('logo%d.png'%n).read_bytes())
Path('Statly.app/Contents/Resources/Statly.icns').write_bytes(pack('icns',icons))
