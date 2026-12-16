from xml.etree import ElementTree as E
from uuid import uuid5,UUID
from pathlib import Path
import hashlib
root=Path('payload')
up='DBD265B2-4A4E-4E40-8DA2-5A11BC8EB891'
def guid(part):return str(uuid5(UUID(up),part)).upper()
def uid(path):return hashlib.sha1(str(path).encode()).hexdigest()[:25]
def elem(p,t,**kwargs): return E.SubElement(p,t,**kwargs)
w=E.Element('Wix',xmlns='http://schemas.microsoft.com/wix/2006/wi')
p=elem(w,'Product',Name='Statly Public',Manufacturer='Statly',Language='1033',Id=guid('version-1.4.0'),Version='1.4.0',UpgradeCode=up)
elem(p,'Package',InstallerVersion='500',InstallScope='perUser',Compressed='yes',Description='Statly for Windows 11')
elem(p,'MajorUpgrade',DowngradeErrorMessage='A newer version of Statly is already installed.')
elem(p,'Media',Id='1',Cabinet='statly.cab',EmbedCab='yes')
elem(p,'Icon',Id='statly.ico',SourceFile='Statly.ico')
elem(p,'Property',Id='ARPPRODUCTICON',Value='statly.ico')
d=elem(p,'Directory',Id='TARGETDIR',Name='SourceDir')
appdata=elem(d,'Directory',Id='LocalAppDataFolder')
programs=elem(appdata,'Directory',Id='AppsRoot',Name='Programs')
main=elem(programs,'Directory',Id='INSTALLDIR',Name='Statly Public')
feat=elem(p,'Feature',Id='App',Title='Statly',Level='1')
def component(parent,ident):
 c=elem(parent,'Component',Id=ident,Guid=guid(ident),Win64='yes')
 elem(c,'RegistryValue',Root='HKCU',Key='Software\\StatlyPublic\\Installer',Name=ident,Type='integer',Value='1',KeyPath='yes')
 elem(feat,'ComponentRef',Id=ident)
 return c
def tree(folder,loc):
 children=sorted(folder.iterdir(),key=lambda f:f.name)
 ident=uid(folder)
 c=component(loc,'C'+ident)
 elem(c,'RemoveFolder',Id='RM'+ident,On='uninstall')
 for f in children:
  if f.is_dir():
   tree(f,elem(loc,'Directory',Id='D'+uid(f),Name=f.name))
  else:
   id='StatlyExe' if f==root/'Statly.exe' else 'F'+uid(f)
   elem(c,'File',Id=id,Name=f.name,Source=str(f))
tree(root,main)
for folder in ['DesktopFolder','ProgramMenuFolder']:
 scdir=elem(d,'Directory',Id=folder)
 c=component(scdir,'Shortcut'+folder)
 elem(c,'Shortcut',Id='Open'+folder,Name='Statly Public',Description='Open Statly',WorkingDirectory='INSTALLDIR',Target='[#StatlyExe]',Icon='statly.ico',IconIndex='0',Directory=folder)
E.indent(w)
E.ElementTree(w).write('Statly.wxs',encoding='utf-8',xml_declaration=True)
