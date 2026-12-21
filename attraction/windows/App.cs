using System;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;

class App {
    const string Title = "Притяжение";
    [STAThread]
    static int Main(string[] args) {
        bool check = Array.IndexOf(args, "--check") >= 0;
        string root = AppDomain.CurrentDomain.BaseDirectory;
        try {
#if SETUP
            root = check ? Path.Combine(root,"windows","build","test-install")
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Attraction");
            if (!check && MessageBox.Show("Установить приложение в " + root +
                " и создать ярлык на рабочем столе?\nПри обновлении сначала закройте окно приложения.",
                Title, MessageBoxButtons.YesNo) != DialogResult.Yes) return 0;
            Directory.CreateDirectory(root);
            foreach (string name in new[]{"engine.exe","Attraction.exe"}) {
                string dest = Path.Combine(root,name);
                string temp = dest + "." + Guid.NewGuid();
                try {
                    using(var input = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
                    using(var output = File.Create(temp)) input.CopyTo(output);
                    if(File.Exists(dest)) File.Replace(temp,dest,null);
                    else File.Move(temp,dest);
                } finally { File.Delete(temp); }
            }
            string exe = Path.Combine(root,"Attraction.exe");
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic link = shell.CreateShortcut(Path.Combine(check ? root :
                Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Title+".lnk"));
            link.TargetPath = exe;
            link.WorkingDirectory = root;
            link.Save();
            using(var app = Process.Start(exe, check ? "--check" : "")) {
                if(check) { app.WaitForExit(); return app.ExitCode; }
            }
#else
            string port = check ? "3149" : "3143";
            string url = "http://127.0.0.1:"+port+"/";
            bool first;
            using(var mutex = new Mutex(true,"Local\\AttractionCourier"+port,out first)) {
                if(!first) { if(check) return 2; Process.Start(url); return 0; }
                string data = Directory.CreateDirectory(Path.Combine(root,"data")).FullName;
                var info = new ProcessStartInfo(Path.Combine(root,"engine.exe")) {
                    UseShellExecute=false, CreateNoWindow=true, WorkingDirectory=root
                };
                info.EnvironmentVariables["ATTRACTION_DB"]=Path.Combine(data,"attraction.sqlite");
                info.EnvironmentVariables["PORT"]=port;
                using(var server = Process.Start(info)) {
                    try {
                        for(int i=0;;i++) {
                            Thread.Sleep(150);
                            if(server.HasExited) throw new Exception("Не удалось запустить сервер. Проверьте порт "+port+" и доступ к "+data);
                            try { Read(url+"api?pilot=demo"); break; }
                            catch(WebException) { if(i>=59) throw; }
                        }
                        foreach(string file in new[]{"","app.js","style.css","icons.js"}) Read(url+file);
                        if(server.HasExited) throw new Exception("Порт занят: "+port);
                        if(!check) {
                            Process.Start(url);
                            MessageBox.Show("Сервер работает по адресу\n"+url+"\n\nОставьте окно открытым во время работы.\nНажмите ОК для остановки.",Title);
                        }
                    } finally { if(!server.HasExited) { server.Kill(); server.WaitForExit(); } }
                }
            }
#endif
            return 0;
        } catch(Exception e) {
            if(check) File.WriteAllText(Path.Combine(root,"check-error.txt"),e.ToString());
            else MessageBox.Show(e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
    static void Read(string url) {
        var req = WebRequest.Create(url);
        req.Proxy=null;
        req.Timeout=3000;
        using(var response=req.GetResponse())
        using(var stream=response.GetResponseStream())
            if(stream.ReadByte()<0) throw new Exception("Пустой ответ "+url);
    }
}
