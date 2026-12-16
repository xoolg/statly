// Only the public macOS interfaces used by the launcher.
#if defined(__arm64__)
typedef _Bool BOOL;
#else
typedef signed char BOOL;
#endif
typedef long NSInteger;
typedef unsigned long NSUInteger;
#define YES ((BOOL)1)
#define NO ((BOOL)0)
#define nil ((id)0)
@class NSString, NSData, NSURL, NSFileHandle, NSMenu, NSMenuItem, NSArray;
__attribute__((objc_root_class))
@interface NSObject { Class isa; }
+ (id)new;
- (BOOL)isEqual:(id)o;
@end
@interface NSString : NSObject
- (NSString *)stringByAppendingPathComponent:(NSString *)part;
- (NSData *)dataUsingEncoding:(NSUInteger)encoding;
- (BOOL)isEqualToString:(NSString *)str;
- (BOOL)hasPrefix:(NSString *)str;
- (NSInteger)compare:(NSString *)other options:(NSUInteger)options;
@end
@interface NSArray : NSObject
+ (id)arrayWithObjects:(const id [])objects count:(NSUInteger)n;
- (NSUInteger)count;
- (id)objectAtIndex:(NSUInteger)idx;
@end
@interface NSURL : NSObject
+ (NSURL *)fileURLWithPath:(NSString *)p;
- (NSString *)path;
@end
@interface NSFileManager : NSObject
+ (NSFileManager *)defaultManager;
- (BOOL)fileExistsAtPath:(NSString *)p;
- (BOOL)isExecutableFileAtPath:(NSString *)p;
- (NSArray *)contentsOfDirectoryAtPath:(NSString *)p error:(id *)err;
@end
extern NSString *NSHomeDirectory(void);
@interface NSUserDefaults : NSObject
+ (NSUserDefaults *)standardUserDefaults;
- (NSString *)stringForKey:(NSString *)key;
- (void)setObject:(id)val forKey:(NSString *)key;
- (void)removeObjectForKey:(NSString *)key;
@end
@interface NSBundle : NSObject
+ (NSBundle *)mainBundle;
- (NSString *)pathForResource:(NSString *)name ofType:(NSString *)ext;
@end
@interface NSFileHandle : NSObject
- (BOOL)writeData:(NSData *)data error:(id *)error;
- (void)closeFile;
@end
@interface NSPipe : NSObject
+ (NSPipe *)pipe;
- (NSFileHandle *)fileHandleForWriting;
@end
@interface NSTask : NSObject
- (void)setExecutableURL:(NSURL *)url;
- (void)setCurrentDirectoryURL:(NSURL *)url;
- (void)setArguments:(NSArray *)argv;
- (void)setStandardInput:(id)pipe;
- (BOOL)launchAndReturnError:(id *)err;
- (BOOL)isRunning;
- (int)terminationStatus;
- (void)terminate;
@end
@interface NSTimer : NSObject
+ (NSTimer *)scheduledTimerWithTimeInterval:(double)s target:(id)t selector:(SEL)sel userInfo:(id)info repeats:(BOOL)rep;
- (void)invalidate;
@end
@interface NSApplication : NSObject
+ (NSApplication *)sharedApplication;
- (BOOL)setActivationPolicy:(NSInteger)p;
- (void)setDelegate:(id)d;
- (void)setMainMenu:(NSMenu *)m;
- (void)activateIgnoringOtherApps:(BOOL)v;
- (void)run;
- (void)terminate:(id)sender;
@end
@interface NSMenu : NSObject
- (NSMenuItem *)addItemWithTitle:(NSString *)title action:(SEL)sel keyEquivalent:(NSString *)key;
- (void)addItem:(NSMenuItem *)item;
@end
@interface NSMenuItem : NSObject
+ (NSMenuItem *)separatorItem;
- (void)setSubmenu:(NSMenu *)m;
- (void)setTarget:(id)t;
@end
@interface NSOpenPanel : NSObject
+ (NSOpenPanel *)openPanel;
- (void)setTitle:(NSString *)title;
- (void)setPrompt:(NSString *)prompt;
- (void)setMessage:(NSString *)msg;
- (void)setCanChooseFiles:(BOOL)v;
- (void)setCanChooseDirectories:(BOOL)v;
- (void)setAllowsMultipleSelection:(BOOL)v;
- (void)setCanCreateDirectories:(BOOL)v;
- (NSInteger)runModal;
- (NSURL *)URL;
@end
@interface NSAlert : NSObject
- (void)setMessageText:(NSString *)text;
- (void)setInformativeText:(NSString *)text;
- (id)addButtonWithTitle:(NSString *)t;
- (NSInteger)runModal;
@end
