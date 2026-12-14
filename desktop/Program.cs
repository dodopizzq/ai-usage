using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

class Overlay : Form {
    readonly Hint hint=new();
    string[] tips=Array.Empty<string>();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rectangle rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Point point);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRoundRectRgn(int x,int y,int right,int bottom,int w,int h);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
    readonly WebView2 view = new() { Dock=DockStyle.Fill, DefaultBackgroundColor=Color.FromArgb(25,25,27) };
    readonly NotifyIcon tray = new() { Icon=SystemIcons.Application, Text="AI Usage", Visible=true };
    readonly System.Windows.Forms.Timer tick = new(){Interval=100};
    [DllImport("user32.dll")] static extern bool EnableWindow(IntPtr h,bool enabled);
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action,uint param,out int value,uint flags);
    static readonly string positionFile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AiUsage","anchor.txt");
    readonly Stopwatch snap=new();
    readonly Point[] anchors=new Point[8];
    int anchor=2;
    bool dragging, moved;
    Point grab, start, press;
    bool PassedThreshold(){
        var delta=Cursor.Position- new Size(press);
        return Math.Max(Math.Abs(delta.X),Math.Abs(delta.Y))>=Math.Max(4,DeviceDpi/20);
    }
    IntPtr last;
    bool target;
    protected override bool ShowWithoutActivation => true;
    protected override CreateParams CreateParams {
        get {var p=base.CreateParams; p.ExStyle |= 0x08000000|0x80; return p;}
    }
    public Overlay(){
        Text="AI Usage";
        Cursor=Cursors.Hand;
        try{
            if(File.Exists(positionFile) && int.TryParse(File.ReadAllText(positionFile),out int saved) && saved>=0 && saved<8) anchor=saved;
        }catch(IOException){}

        FormBorderStyle=FormBorderStyle.None;
        ShowInTaskbar=false;
        TopMost=true;
        Opacity=.94;
        StartPosition=FormStartPosition.Manual;
        Bounds=new Rectangle(-5000,-5000,296,104);
        var menu=new ContextMenuStrip();
        var positions=new ToolStripMenuItem("Расположение");
        string[] labels={"Слева сверху","Сверху по центру","Справа сверху","Слева по центру","Справа по центру","Слева снизу","Снизу по центру","Справа снизу"};
        for(int i=0;i<8;i++){
            int index=i;
            positions.DropDownItems.Add(labels[i],null,(_,_)=>DockAt(index));
        }
        menu.Items.Add(positions);
        menu.Items.Add("Закрыть виджет",null,(_,_)=>Close());
        tray.ContextMenuStrip=menu;
        Controls.Add(view);
        FormClosed+=(_,_)=>{hint.Dispose();tick.Dispose();tray.Dispose();menu.Dispose();};
        tick.Tick+=(_,_)=>Follow();
    }
    protected override async void OnShown(EventArgs args){
        base.OnShown(args);
        try{
            var folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AiUsage","WebView");
            var env=await CoreWebView2Environment.CreateAsync(null,folder);
            await view.EnsureCoreWebView2Async(env);
            view.CoreWebView2.Settings.AreDefaultContextMenusEnabled=false;
            view.CoreWebView2.Settings.IsZoomControlEnabled=false;
            view.CoreWebView2.WebMessageReceived+=(_,e)=>{
                if(e.Source!="http://127.0.0.1:4176/")return;
                var values=System.Text.Json.JsonSerializer.Deserialize<string[]>(e.WebMessageAsJson);
                if(values?.Length==2)tips=values;
            };
            view.CoreWebView2.NavigationCompleted+=(_,e)=>{if(e.IsSuccess){EnableWindow(view.Handle,false);tick.Start();}};
            view.Source=new Uri("http://127.0.0.1:4176/");
        }catch(Exception e){MessageBox.Show(e.Message,"AI Usage");Close();}
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x21){m.Result=(IntPtr)3;return;} // MA_NOACTIVATE
        base.WndProc(ref m);
    }
    protected override void OnMouseDown(MouseEventArgs e){
        base.OnMouseDown(e);
        if(e.Button!=MouseButtons.Left || !target)return;
        hint.Dismiss();
        grab=e.Location;
        press=PointToScreen(grab);
        moved=false;
        dragging=true;
        Capture=true;
        snap.Reset();
        tick.Interval=15;
    }
    protected override void OnMouseUp(MouseEventArgs e){
        if(dragging && e.Button==MouseButtons.Left)Release(true);
        base.OnMouseUp(e);
    }
    void Release(bool clicked=false){
        dragging=false;
        Capture=false;
        if(!moved && !PassedThreshold()){
            if(clicked && grab.X*296.0/Width<82)view.CoreWebView2.PostWebMessageAsString("emotion");
            tick.Interval=80;
            return;
        }
        var here=Location;
        DockAt(Enumerable.Range(0,8).MinBy(i=>Math.Pow(here.X-anchors[i].X,2)+Math.Pow(here.Y-anchors[i].Y,2)));
    }
    void DockAt(int index){
        anchor=index;
        start=Location;
        try{File.WriteAllText(positionFile,index.ToString());}
        catch(IOException){} catch(UnauthorizedAccessException){}
        snap.Reset();
        if(Visible && SystemParametersInfo(0x1042,0,out int motion,0) && motion!=0){
            tick.Interval=15;
            snap.Restart();
        }else tick.Interval=80;
        Follow();
    }
    void Conceal(){
        hint.Dismiss();
        dragging=false;
        Capture=false;
        snap.Reset();
        tick.Interval=100;
        if(Visible)Hide();
    }
    void Follow(){
        var h=GetForegroundWindow();
        if(h!=last){
            last=h;
            target=false;
            GetWindowThreadProcessId(h,out int pid);
            try{
                using var process=Process.GetProcessById(pid);
                target=process.ProcessName.Equals("Codex",StringComparison.OrdinalIgnoreCase) ||
                    (process.ProcessName=="ChatGPT" && process.MainModule?.FileName.Contains("OpenAI.Codex",StringComparison.OrdinalIgnoreCase)==true);
            } catch (Exception) { target=false; }
        }
        Point origin=new();
        if(!target || IsIconic(h) || !GetClientRect(h,out var client) || !ClientToScreen(h,ref origin)){
            Conceal();
            return;
        }
        var dpi=GetDpiForWindow(h);
        int px(int n)=>(int)Math.Round(n*dpi/96.0);
        if(client.Width<px(340)||client.Height<px(230)||dpi==0){
            Conceal();
            return;
        }
        int left=origin.X+px(20),right=origin.X+client.Width-px(316);
        int top=origin.Y+px(92),bottom=origin.Y+client.Height-px(124);
        int middleX=(left+right)/2,middleY=Math.Clamp(origin.Y+(client.Height-px(104))/2,top,bottom);
        anchors[0]=new(left,top); anchors[1]=new(middleX,top); anchors[2]=new(right,top);
        anchors[3]=new(left,middleY); anchors[4]=new(right,middleY);
        anchors[5]=new(left,bottom); anchors[6]=new(middleX,bottom); anchors[7]=new(right,bottom);
        Point dest=anchors[anchor];
        if(dragging){
            var mouse=Cursor.Position;
            dest=new(Math.Clamp(mouse.X-grab.X,left,right),Math.Clamp(mouse.Y-grab.Y,top,bottom));
            if(!Capture){Release();return;}
            moved |= PassedThreshold();
            if(!moved)return;
        }else if(snap.IsRunning){
            double t=Math.Min(1,snap.Elapsed.TotalMilliseconds/270);
            double f=1-Math.Pow(1-t,4);
            dest=new(start.X+(int)Math.Round((dest.X-start.X)*f),start.Y+(int)Math.Round((dest.Y-start.Y)*f));
            if(t>=1){snap.Reset();tick.Interval=80;}
        }
        var box=new Rectangle(dest,new Size(px(296),px(104)));
        bool reshape=Region==null || Size!=box.Size;
        if(Bounds!=box)Bounds=box;
        if(reshape){
            var hr=CreateRoundRectRgn(0,0,Width+1,Height+1,px(40),px(40));
            Region=Region.FromHrgn(hr);
            DeleteObject(hr);
        }
        if(!Visible) Show();
        UpdateHint();
    }
    protected override void OnMouseMove(MouseEventArgs e){
        base.OnMouseMove(e);
        UpdateHint();
    }
    protected override void OnMouseLeave(EventArgs e){
        base.OnMouseLeave(e);
        hint.Dismiss();
    }
    void UpdateHint(){
        var p=PointToClient(Cursor.Position);
        double x=p.X*296.0/Math.Max(1,Width);
        if(dragging || !Visible || !ClientRectangle.Contains(p) || x<82 || tips.Length!=2){
            hint.Dismiss();
            return;
        }
        hint.Track(tips[x<189?0:1],Cursor.Position,Bounds,DeviceDpi);
    }
    [STAThread] static void Main(){
        using var mutex=new Mutex(true,"Local\\AiUsageCodexWidget",out bool first);
        if(!first)return;
        ApplicationConfiguration.Initialize();
        Application.Run(new Overlay());
    }
}

sealed class Hint : Form {
    readonly System.Windows.Forms.Timer frame=new(){Interval=15};
    readonly Stopwatch clock=new();
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action,uint param,out int value,uint flags);
    double x,y,alpha;
    Point goal;
    bool showing;
    readonly bool motion=SystemParametersInfo(0x1042,0,out int enabled,0) && enabled!=0;
    protected override bool ShowWithoutActivation=>true;
    protected override CreateParams CreateParams{
        get {var p=base.CreateParams;p.ExStyle|=0x08000000|0x80|0x20|0x80000;return p;}
    }
    public Hint(){
        FormBorderStyle=FormBorderStyle.None;
        StartPosition=FormStartPosition.Manual;
        TopMost=true;
        ShowInTaskbar=false;
        BackColor=Color.FromArgb(42,43,50);
        ForeColor=Color.WhiteSmoke;
        Font=new Font("Segoe UI",9f);
        DoubleBuffered=true;
        frame.Tick+=(_,_)=>Step();
    }
    protected override void Dispose(bool disposing){
        if(disposing)frame.Dispose();
        base.Dispose(disposing);
    }
    protected override void OnPaint(PaintEventArgs e){
        TextRenderer.DrawText(e.Graphics,Text,Font,ClientRectangle,ForeColor,TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.SingleLine);
    }
    public void Track(string text,Point cursor,Rectangle widget,int dpi){
        if(Text!=text){Text=text;Invalidate();}
        int px(int n)=>(int)Math.Round(n*dpi/96.0);
        var area=Screen.FromPoint(cursor).WorkingArea;
        var size=new Size(px(174),px(32));
        int top=Math.Max(widget.Bottom+px(6),cursor.Y+px(20));
        if(top+size.Height>area.Bottom)top=Math.Min(widget.Top-px(6),cursor.Y-px(14))-size.Height;
        var next=new Point(Math.Clamp(cursor.X-size.Width/2,area.Left+4,area.Right-size.Width-4),top);
        if(showing && next==goal && Size==size)return;
        goal=next;
        showing=true;
        if(!Visible){
            x=goal.X;y=goal.Y+px(4);
            Opacity=0;
            Location=new Point((int)x,(int)y);
            Show();
        }
        if(Size!=size || Region==null){
            Size=size;
            using var path=new System.Drawing.Drawing2D.GraphicsPath();
            int d=px(22);
            path.AddArc(0,0,d,d,180,90);path.AddArc(Width-d,0,d,d,270,90);
            path.AddArc(Width-d,Height-d,d,d,0,90);path.AddArc(0,Height-d,d,d,90,90);
            path.CloseFigure();Region=new Region(path);
        }
        Animate();
    }
    public void Dismiss(){
        if(!showing)return;
        showing=false;
        Animate();
    }
    void Animate(){
        if(!motion){Step();return;}
        if(!frame.Enabled){clock.Restart();frame.Start();}
    }
    void Step(){
        double dt=clock.Elapsed.TotalSeconds;
        clock.Restart();
        double k=motion?1-Math.Exp(-dt*17):1;
        x+=(goal.X-x)*k;y+=(goal.Y-y)*k;
        double to=showing?1:0;
        alpha+=(to-alpha)*(motion?1-Math.Exp(-dt*25):1);
        Location=new Point((int)Math.Round(x),(int)Math.Round(y));
        Opacity=alpha;
        if(Math.Abs(alpha-to)<.01 && (!showing || Location==goal)){
            frame.Stop();Opacity=alpha=to;
            if(!showing)Hide();
        }
    }
}
