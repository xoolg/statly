#import "objc.h"
extern void (*signal(int, void (*)(int)))(int);
static NSApplication *app;
static NSUserDefaults *settings;
static NSFileManager *files;
static NSTask *task;
static NSPipe *input;
static BOOL finished, choosing;

static NSString *join(NSString *a, NSString *b) {
    return [a stringByAppendingPathComponent:b];
}
static BOOL exists(NSString *dir, NSString *name) {
    return dir && [files fileExistsAtPath:join(dir, name)];
}
static BOOL valid(NSString *dir) {
    return exists(dir, @"public/statly-public.txt") && exists(dir, @"server.js") && exists(dir, @"providers.js") &&
        exists(dir, @"public/index.html") && exists(dir, @"public/app.js") &&
        exists(dir, @"node_modules/express/package.json");
}
static void alert(NSString *title, NSString *details) {
    [app activateIgnoringOtherApps:YES];
    NSAlert *msg = [NSAlert new];
    [msg setMessageText:title];
    [msg setInformativeText:details];
    [msg addButtonWithTitle:@"OK"];
    [msg runModal];
}
static NSString *chooseFolder(void) {
    choosing=YES;
    [app activateIgnoringOtherApps:YES];
    NSOpenPanel *p = [NSOpenPanel openPanel];
    [p setCanChooseFiles:NO];
    [p setCanChooseDirectories:YES];
    [p setCanCreateDirectories:NO];
    [p setAllowsMultipleSelection:NO];
    [p setTitle:@"Statly"];
    [p setMessage:@"Vyberte složku Statly Public Data. Obsahuje server.js, public a node_modules."];
    [p setPrompt:@"Vybrat složku"];
    NSString *dir=nil;
    while ([p runModal] == 1) {
        NSString *candidate = [[p URL] path];
        if (valid(candidate)) {
            dir=candidate;
            [settings setObject:dir forKey:@"StatlyPublicFolder"];
            break;
        }
        alert(@"V této složce není kompletní Statly",
              @"Zvolte složku Statly Public Data s nainstalovaným Statly, která obsahuje server.js, public a node_modules. Samotná složka public ani rozbalená aktualizace nestačí.");
    }
    choosing=NO;
    return dir;
}
static NSString *nodePath(void) {
    NSString *home = NSHomeDirectory();
    NSArray *paths = @[
       @"/opt/homebrew/bin/node", @"/usr/local/bin/node",
       join(home,@".volta/bin/node"), join(home,@".local/bin/node"),
       @"/opt/homebrew/opt/node@24/bin/node", @"/usr/local/opt/node@24/bin/node",
       @"/opt/homebrew/opt/node@22/bin/node", @"/usr/local/opt/node@22/bin/node",
       @"/opt/local/bin/node", @"/usr/bin/node" ];
    for (NSUInteger i=0;i<[paths count];i++) {
        NSString *path=[paths objectAtIndex:i];
        if ([files isExecutableFileAtPath:path]) return path;
    }
    NSArray *roots = @[ @".nvm/versions/node", @".local/share/fnm/node-versions",
        @"Library/Application Support/fnm/node-versions", @".asdf/installs/nodejs",
        @".local/share/mise/installs/node" ];
    for (NSUInteger i=0;i<[roots count];i++) {
        NSString *base=join(home,[roots objectAtIndex:i]);
        NSArray *versions=[files contentsOfDirectoryAtPath:base error:0];
        NSString *best=nil, *path=nil;
        for (NSUInteger j=0;j<[versions count];j++) {
            NSString *v=[versions objectAtIndex:j];
            NSString *exe=join(join(base,v), (i==1 || i==2) ? @"installation/bin/node" : @"bin/node");
            if ([files isExecutableFileAtPath:exe] && (!best || [v compare:best options:64] > 0)) {
                best=v;
                path=exe;
            }
        }
        if (path) return path;
    }
    return nil;
}
@interface Controller : NSObject
- (void)openPage:(id)sender;
- (void)tick:(NSTimer *)timer;
- (void)changeFolder:(id)sender;
@end
@implementation Controller
- (void)applicationDidFinishLaunching:(id)note {
    NSString *dir=[settings stringForKey:@"StatlyPublicFolder"];
    if (!valid(dir)) dir=chooseFolder();
    if (!dir) { [app terminate:nil]; return; }
    NSString *node=nodePath();
    if (!node) {
        alert(@"Statly nemůže najít Node.js", @"Nainstalujte Node.js 24 LTS z nodejs.org do výchozí složky a spusťte Statly znovu.");
        [app terminate:nil]; return;
    }
    NSString *script=[[NSBundle mainBundle] pathForResource:@"launcher" ofType:@"mjs"];
    if (!script) {
        alert(@"Chybí část aplikace", @"Rozbalte Statly Public.app znovu a přesuňte ji do Aplikací.");
        [app terminate:nil]; return;
    }
    task=[NSTask new];
    input=[NSPipe new];
    [task setExecutableURL:[NSURL fileURLWithPath:node]];
    [task setCurrentDirectoryURL:[NSURL fileURLWithPath:dir]];
    [task setArguments:@[@"--env-file-if-exists=.env",script]];
    [task setStandardInput:input];
    if (![task launchAndReturnError:0]) {
        [settings removeObjectForKey:@"StatlyPublicFolder"];
        alert(@"Statly se nepodařilo spustit", @"Ověřte přístup ke složce Statly a instalaci Node.js. Při dalším spuštění zvolte složku znovu.");
        [app terminate:nil]; return;
    }
    [NSTimer scheduledTimerWithTimeInterval:0.8 target:self selector:@selector(tick:) userInfo:nil repeats:YES];
}
- (void)tick:(NSTimer *)timer {
    if (finished || [task isRunning]) return;
    finished=YES;
    [timer invalidate];
    int code=[task terminationStatus];
    if (code==12)
        alert(@"Port je obsazený", @"Na místní adrese už běží jiná služba. Ukončete ji a otevřete Statly znovu.");
    else if (code==13)
        alert(@"Prohlížeč se neotevřel", @"Zkontrolujte výchozí prohlížeč v Nastavení systému a spusťte Statly znovu.");
    else if (code==14)
        alert(@"Neplatný port", @"Zkontrolujte hodnotu PORT v souboru .env. Výchozí port je 3210.");
    else if (code!=0) {
        [settings removeObjectForKey:@"StatlyPublicFolder"];
        alert(@"Statly se zastavilo", @"Při dalším spuštění vyberte původní složku s funkční instalací Statly Public. Ověřte, že používáte Node.js 24 LTS a že má aplikace přístup k této složce.");
    }
    [app terminate:nil];
}
- (void)openPage:(id)sender {
    if (!choosing && [task isRunning])
        [[input fileHandleForWriting] writeData:[@"open\n" dataUsingEncoding:4] error:0];
}
- (BOOL)applicationShouldHandleReopen:(NSApplication *)application hasVisibleWindows:(BOOL)visible {
    [self openPage:nil];
    return NO;
}
- (void)changeFolder:(id)sender {
    if (choosing) return;
    if (chooseFolder()) {
        alert(@"Složka byla uložena", @"Statly se nyní ukončí. Dalším kliknutím na ikonu otevřete vybranou instalaci.");
        [app terminate:nil];
    }
}
- (void)applicationWillTerminate:(id)note {
    finished=YES;
    if ([task isRunning]) {
        [[input fileHandleForWriting] closeFile];
        [task terminate];
    }
}
@end
int main(void) {
    @autoreleasepool {
        signal(13, (void (*)(int))1); // SIGPIPE if the child has just exited
        app=[NSApplication sharedApplication];
        [app setActivationPolicy:0];
        files=[NSFileManager defaultManager];
        settings=[NSUserDefaults standardUserDefaults];
        Controller *delegate=[Controller new];
        [app setDelegate:delegate];
        NSMenu *main=[NSMenu new];
        NSMenuItem *top=[main addItemWithTitle:@"Statly" action:0 keyEquivalent:@""];
        NSMenu *menu=[NSMenu new];
        [[menu addItemWithTitle:@"Otevřít Statly" action:@selector(openPage:) keyEquivalent:@"o"] setTarget:delegate];
        [[menu addItemWithTitle:@"Změnit složku Statly…" action:@selector(changeFolder:) keyEquivalent:@","] setTarget:delegate];
        [menu addItem:[NSMenuItem separatorItem]];
        [[menu addItemWithTitle:@"Ukončit Statly" action:@selector(terminate:) keyEquivalent:@"q"] setTarget:app];
        [top setSubmenu:menu];
        [app setMainMenu:main];
        [app run];
    }
    return 0;
}
