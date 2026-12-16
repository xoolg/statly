#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <shellapi.h>
#include <strsafe.h>
#include <wchar.h>

#define TRAY (WM_APP + 3)
#define REOPEN (WM_APP + 4)
#define OPEN_ID 101
#define HELP_ID 102
#define QUIT_ID 103
#define URL L"http://localhost:3210/"
static const wchar_t windowClass[] = L"StatlyDesktop.Public.DBD265B2";
static NOTIFYICONDATAW tray;
static UINT taskbarCreated;
static wchar_t folder[32768];
static HANDLE child, shutdownPipe, startupPipe;
static BOOL ready;
static ULONGLONG launched;
static int ticks;
static int errorCode;
static void warning(const wchar_t *msg) {
    MessageBoxW(NULL,msg,L"Statly",MB_OK|MB_ICONWARNING|MB_SETFOREGROUND);
}
static void openPage(void) {
    if (ready && WaitForSingleObject(child,0)==WAIT_TIMEOUT &&
        (INT_PTR)ShellExecuteW(NULL,L"open",URL,NULL,NULL,SW_SHOWNORMAL)<=32)
        warning(L"V prohlížeči otevřete http://localhost:3210/");
}
static void help(void) {
    wchar_t file[32768];
    if (FAILED(StringCchPrintfW(file,ARRAYSIZE(file),L"%ls\\Prvni-kroky.html",folder)) ||
        (INT_PTR)ShellExecuteW(NULL,L"open",file,NULL,NULL,SW_SHOWNORMAL)<=32)
        warning(L"Ve Statly klikněte na otazník vpravo nahoře.");
}
static void release(HANDLE *h) {
    if (*h && *h != INVALID_HANDLE_VALUE) CloseHandle(*h);
    *h = NULL;
}
static BOOL startServer(void) {
    DWORD n = GetModuleFileNameW(NULL,folder,ARRAYSIZE(folder));
    if (!n || n>=ARRAYSIZE(folder)) return FALSE;
    wchar_t *slash = wcsrchr(folder,L'\\');
    if (!slash) return FALSE;
    *slash=0;
    wchar_t binary[32768];
    if (FAILED(StringCchPrintfW(binary,ARRAYSIZE(binary),L"%ls\\node.exe",folder))) return FALSE;
    SECURITY_ATTRIBUTES sa = {sizeof(sa),NULL,TRUE};
    STARTUPINFOW si = {0};
    PROCESS_INFORMATION process = {0};
    si.cb=sizeof(si);
    si.dwFlags=STARTF_USESTDHANDLES;
    BOOL ok=FALSE;
    if (!CreatePipe(&si.hStdInput,&shutdownPipe,&sa,0) ||
        !SetHandleInformation(shutdownPipe,HANDLE_FLAG_INHERIT,0) ||
        !CreatePipe(&startupPipe,&si.hStdOutput,&sa,0) ||
        !SetHandleInformation(startupPipe,HANDLE_FLAG_INHERIT,0)) goto cleanup;
    si.hStdError=CreateFileW(L"NUL",GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_WRITE,&sa,OPEN_EXISTING,0,NULL);
    if (si.hStdError==INVALID_HANDLE_VALUE) goto cleanup;
    // Ignore machine-wide Node setup. This build has its own runtime and modules.
    SetEnvironmentVariableW(L"NODE_OPTIONS",NULL);
    SetEnvironmentVariableW(L"NODE_PATH",NULL);
    wchar_t command[]=L"node.exe desktop.mjs";
    if (!CreateProcessW(binary,command,NULL,NULL,TRUE,CREATE_NO_WINDOW,NULL,folder,&si,&process)) goto cleanup;
    CloseHandle(process.hThread);
    child=process.hProcess;
    launched=GetTickCount64();
    ok=TRUE;
cleanup:
    release(&si.hStdInput);
    release(&si.hStdOutput);
    release(&si.hStdError);
    return ok;
}
static void stopServer(void) {
    release(&shutdownPipe);
    release(&startupPipe);
    if (child) WaitForSingleObject(child,2400);
    release(&child);
}
static void popup(HWND window) {
    POINT pt; GetCursorPos(&pt);
    HMENU menu=CreatePopupMenu();
    AppendMenuW(menu,MF_STRING,OPEN_ID,L"Otevřít Statly");
    AppendMenuW(menu,MF_STRING,HELP_ID,L"První kroky");
    AppendMenuW(menu,MF_SEPARATOR,0,NULL);
    AppendMenuW(menu,MF_STRING,QUIT_ID,L"Ukončit Statly");
    SetMenuDefaultItem(menu,OPEN_ID,FALSE);
    SetForegroundWindow(window);
    UINT selected=TrackPopupMenu(menu,TPM_RIGHTBUTTON|TPM_RETURNCMD,pt.x,pt.y,0,window,NULL);
    PostMessageW(window,WM_NULL,0,0);
    DestroyMenu(menu);
    if (selected==OPEN_ID) openPage();
    if (selected==HELP_ID) help();
    if (selected==QUIT_ID) PostMessageW(window,WM_CLOSE,0,0);
}
static LRESULT CALLBACK handle(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    if (taskbarCreated && msg==taskbarCreated) {
        Shell_NotifyIconW(NIM_ADD,&tray);
        return 0;
    }
    switch(msg) {
    case TRAY:
        if (lp==WM_LBUTTONUP || lp==NIN_KEYSELECT) openPage();
        if (lp==WM_RBUTTONUP || lp==WM_CONTEXTMENU) popup(w);
        return 0;
    case REOPEN:
        openPage();
        return 0;
    case WM_TIMER: {
        if (!child) return 0;
        DWORD status=0;
        if (WaitForSingleObject(child,0)!=WAIT_TIMEOUT) {
            GetExitCodeProcess(child,&status);
            errorCode=(status==12)?12:11;
            DestroyWindow(w);
            return 0;
        }
        if (!ready) {
            DWORD available=0, read=0; char reply[5];
            if (PeekNamedPipe(startupPipe,NULL,0,NULL,&available,NULL) && available>=5 &&
                ReadFile(startupPipe,reply,5,&read,NULL) && read==5 && memcmp(reply,"READY",5)==0) {
                ready=TRUE;
                SetTimer(w,1,1000,NULL);
                openPage();
            } else if (GetTickCount64()-launched>45000) {
                errorCode=11;
                DestroyWindow(w);
            }
        }
        if (++ticks==8) Shell_NotifyIconW(NIM_ADD,&tray);
        return 0;
    }
    case WM_QUERYENDSESSION: return TRUE;
    case WM_ENDSESSION: if (wp) DestroyWindow(w); return 0;
    case WM_CLOSE: DestroyWindow(w); return 0;
    case WM_DESTROY:
        KillTimer(w,1);
        Shell_NotifyIconW(NIM_DELETE,&tray);
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(w,msg,wp,lp);
}
int WINAPI wWinMain(HINSTANCE instance, HINSTANCE prev, LPWSTR cmd, int show) {
    (void)prev; (void)cmd; (void)show;
    HANDLE lock=CreateMutexW(NULL,FALSE,L"Local\\StatlyDesktop.Public.DBD265B2");
    if (lock && GetLastError()==ERROR_ALREADY_EXISTS) {
        for(int i=0;i<80;i++){
            HWND existing=FindWindowW(windowClass,NULL);
            if(existing){ PostMessageW(existing,REOPEN,0,0); CloseHandle(lock); return 0; }
            Sleep(25);
        }
        CloseHandle(lock);
        warning(L"Statly se právě spouští nebo ukončuje. Zkuste to za chvíli.");
        return 1;
    }
    WNDCLASSW cls={0};
    cls.hInstance=instance;
    cls.lpszClassName=windowClass;
    cls.lpfnWndProc=handle;
    cls.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(1));
    RegisterClassW(&cls);
    HWND win=CreateWindowExW(0,windowClass,L"Statly",WS_OVERLAPPED,0,0,0,0,NULL,NULL,instance,NULL);
    taskbarCreated=RegisterWindowMessageW(L"TaskbarCreated");
    if(!win || !startServer()) {
        errorCode=11;
    } else {
        tray.cbSize=sizeof(tray);
        tray.hWnd=win;
        tray.uID=1;
        tray.uFlags=NIF_ICON|NIF_TIP|NIF_MESSAGE;
        tray.uCallbackMessage=TRAY;
        tray.hIcon=cls.hIcon;
        StringCchCopyW(tray.szTip,ARRAYSIZE(tray.szTip),L"Statly Public – otevřít přehled");
        Shell_NotifyIconW(NIM_ADD,&tray);
        SetTimer(win,1,100,NULL);
        MSG msg;
        while(GetMessageW(&msg,NULL,0,0)>0) {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    stopServer();
    release(&lock);
    if(errorCode==12)
        warning(L"Port 3210 už používá jiná aplikace. Zavřete ji a spusťte Statly znovu.");
    else if(errorCode)
        warning(L"Statly se nepodařilo spustit. Zkuste aplikaci spustit znovu. Pokud se chyba opakuje, opravte instalaci Statly ve Windows.");
    return errorCode;
}
