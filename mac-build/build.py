from pathlib import Path
import plistlib, subprocess, shutil
def run(*args):
    subprocess.run(args,check=True)
root=Path('Statly.app/Contents')
res=root/'Resources'
exe=root/'MacOS'/'Statly'
res.mkdir(parents=True,exist_ok=True)
exe.parent.mkdir(parents=True,exist_ok=True)
shutil.copyfile('launcher.mjs',res/'launcher.mjs')
run('python3','makeicon.py')
(root/'Info.plist').write_bytes(plistlib.dumps(dict(CFBundleName='Statly Public', CFBundleDisplayName='Statly Public',
 CFBundleVersion='150', CFBundleShortVersionString='1.5.0',CFBundleInfoDictionaryVersion='6.0',
 CFBundleIdentifier='org.statly.public.launcher',CFBundlePackageType='APPL',CFBundleExecutable='Statly',
 CFBundleIconFile='Statly.icns', CFBundleDevelopmentRegion='cs',LSMinimumSystemVersion='12.0',
 NSHighResolutionCapable=True, NSPrincipalClass='NSApplication', NSAppSleepDisabled=True,
 NSDownloadsFolderUsageDescription='Statly potřebuje přístup k vámi vybrané instalaci.',
 NSDocumentsFolderUsageDescription='Statly potřebuje přístup k vámi vybrané instalaci.',
 NSDesktopFolderUsageDescription='Statly potřebuje přístup k vámi vybrané instalaci.')))
def stub(name,location,syms):
    targets='[ arm64-macos, x86_64-macos ]'
    Path('lib'+name+'.tbd').write_text(f"""--- !tapi-tbd
tbd-version: 4
targets: {targets}
install-name: '{location}'
exports:
  - targets: {targets}
    symbols: [ {', '.join(syms.split())} ]
...
""")
for framework,classes,extra in [
 ('Foundation','NSArray NSUserDefaults NSTimer NSFileManager NSTask NSPipe NSBundle NSURL','_NSHomeDirectory'),
 ('AppKit','NSAlert NSMenu NSMenuItem NSOpenPanel NSApplication',''),
 ('CoreFoundation','','___CFConstantStringClassReference')]:
    stub(framework,f'/System/Library/Frameworks/{framework}.framework/Versions/'+('C' if framework in ('AppKit','Foundation') else 'A')+'/'+framework,
        ' '.join('_OBJC_CLASS_$_'+x for x in classes.split())+' '+extra)
stub('objc','/usr/lib/libobjc.A.dylib','_objc_autoreleasePoolPush _objc_autoreleasePoolPop _objc_msgSend _OBJC_CLASS_$_NSObject _OBJC_METACLASS_$_NSObject __objc_empty_cache')
run('bash','compile.sh')
for a in ('x86_64','arm64'):
    run('tools/usr/lib/llvm-19/bin/ld64.lld','-o',a,'-arch',a,'-platform_version','macos','12.0','14.0','-no_adhoc_codesign','-S','-x','-headerpad_max_install_names',a+'.o','-L.','-lAppKit','-lFoundation','-lCoreFoundation','-lobjc','-Ltools/ziglang/lib/libc/darwin','-lSystem')
run('tools/rcodesign','macho-universal-create','-o',exe,'x86_64','arm64')
exe.chmod(0o755)
for p in Path('Statly.app').rglob('*'):
    if p!=exe:p.chmod(0o755 if p.is_dir() else 0o644)
Path('Statly.app').chmod(0o755)
run('tools/rcodesign','sign','Statly.app')
run('file',exe)
